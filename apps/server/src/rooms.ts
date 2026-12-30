/**
 * Odaları ve bağlantı → koltuk eşlemesini tutar; doğrulanmış istemci mesajlarını yönlendirir.
 * Oda durumu yalnız bellekte (SPEC §11: ilk sürüm, kalıcı veri yok).
 */
import { GAME_VERSIONS, PROTOCOL_VERSION, ROOM_CODE_LENGTH, type GameClientMessage as ClientMessage, type ErrorCode, type GameKind } from "@king/protocol";
import { parseRules } from "@king/games";
import type { BaseRoom, BaseRoomOptions, Conn, RoomTiming } from "./baseRoom.js";
import { moduleOf, type BotDecider } from "./bots.js";
import { ModuleRoom } from "./moduleRoom.js";
import { Room } from "./room.js";
import { playerId } from "./lobby.js";
import type { Ratings } from "./ratings.js";

export interface ManagerOptions {
  readonly decide: BotDecider;
  readonly random: () => number;
  readonly token: () => string;
  readonly maxRooms?: number;
  readonly timing?: Partial<RoomTiming>;
  readonly now?: () => number;
  /** Oda artık yeni oyuncu almıyor (kapandı ya da oyun başladı): lobideki çağrılar düşer. */
  readonly onRoomClosedToJoin?: (code: string) => void;
  /** Bir adresin aynı anda açık tutabileceği en çok oda (tek kişi sunucuyu "dolu" göstermesin). */
  readonly maxRoomsPerIp?: number;
  /** Sunucunun oyun sürümleri (testte değiştirilebilir). */
  readonly gameVersions?: Readonly<Record<GameKind, string>>;
  /** Güç puanları. */
  readonly ratings?: Ratings;
}

/** Bir adresin varsayılan oda sınırı. */
/** Bir adresten aynı anda kurulabilecek oda (kahvehane gibi ortak ağda birçok kişi olabilir). */
export const MAX_ROOMS_PER_IP = 16;

interface Binding {
  readonly room: BaseRoom;
}

export class RoomManager {
  private readonly rooms = new Map<string, BaseRoom>();
  private readonly bindings = new Map<Conn, Binding>();
  /** Odayı kuran adres (adres başına oda sınırı için). */
  private readonly creators = new Map<BaseRoom, string>();
  private readonly options: ManagerOptions;

  constructor(options: ManagerOptions) {
    this.options = options;
  }

  get roomCount(): number {
    return this.rooms.size;
  }

  /** Bağlı bir insanın oynadığı, süren oyunlar. */
  get playingCount(): number {
    return [...this.rooms.values()].filter((room) => room.isPlaying).length;
  }

  room(code: string): BaseRoom | undefined {
    return this.rooms.get(code);
  }

  /** Lobi teklifi: oda var, lobide, boş koltuğu var ve jeton oradaki bir oyuncunun. */
  acceptsInvite(code: string, token: string): boolean {
    return this.rooms.get(code)?.acceptsInviteFrom(token) ?? false;
  }

  /** Doğrulanmış mesajı işler; hata olursa bağlantıya `error` gönderir ve kodu döner. */
  message(conn: Conn, message: ClientMessage): ErrorCode | null {
    const error = this.route(conn, message);
    if (error !== null) conn.send({ type: "error", code: error });
    return error;
  }

  /** Bağlantı kapandı. */
  disconnect(conn: Conn): void {
    const binding = this.bindings.get(conn);
    if (!binding) return;
    this.bindings.delete(conn);
    binding.room.disconnect(binding.room.seatOf(conn), conn);
  }

  /** Bütün odaları kapatır (sunucu kapanırken). */
  closeAll(): void {
    for (const room of [...this.rooms.values()]) room.close();
  }

  private route(conn: Conn, message: ClientMessage): ErrorCode | null {
    const binding = this.bindings.get(conn);
    switch (message.type) {
      case "create":
      case "join":
      case "resume": {
        if (message.v !== PROTOCOL_VERSION) return "version";
        // Uygulama ile sunucu oyunun kuralında anlaşamıyorsa hamleler sessizce reddedilmesin: baştan söylenir.
        // (Uygulama `gv`yi hep gönderir; göndermeyen yalnız testteki sahte istemcidir.)
        const game: GameKind | undefined = message.type === "create" ? message.game : this.rooms.get(message.code)?.kind;
        const versions = this.options.gameVersions ?? GAME_VERSIONS;
        if (game !== undefined && message.gv !== undefined && message.gv[game] !== versions[game]) return "gameVersion";
        // Bir bağlantı tek koltukta oturur; başka odaya geçmek için önce çıkılır.
        if (binding && !binding.room.isClosed) return "notAllowed";
        if (binding) this.bindings.delete(conn);
        return this.enter(conn, message);
      }
      case "kick": {
        if (!binding) return "notInRoom";
        const seat = binding.room.kick(binding.room.seatOf(conn), message.seat);
        if (typeof seat === "string") return seat;
        this.dropUnseated(binding.room);
        return null;
      }
      case "sit": {
        if (!binding) return "notInRoom";
        const seat = binding.room.sit(binding.room.seatOf(conn), message.seat);
        return typeof seat === "string" ? seat : null;
      }
      default: {
        if (!binding) return "notInRoom";
        if (message.type === "leave") this.bindings.delete(conn);
        return binding.room.handle(binding.room.seatOf(conn), message);
      }
    }
  }

  /** Koltuğu başka bağlantıya geçmiş ya da masadan çıkarılmış bağlantıları bırakır. */
  private dropUnseated(room: BaseRoom): void {
    for (const [conn, b] of this.bindings) if (b.room === room && room.seatOf(conn) === -1) this.bindings.delete(conn);
  }

  private enter(conn: Conn, message: Extract<ClientMessage, { type: "create" | "join" | "resume" }>): ErrorCode | null {
    let room: BaseRoom | null | undefined;
    let result: number | ErrorCode;
    const player = message.type !== "resume" && message.player !== undefined ? playerId(message.player) : null;
    if (message.type === "create") {
      if (this.rooms.size >= (this.options.maxRooms ?? 500)) return "serverFull";
      if (conn.ip !== undefined && [...this.creators.values()].filter((ip) => ip === conn.ip).length >= (this.options.maxRoomsPerIp ?? MAX_ROOMS_PER_IP)) return "tooMany";
      room = this.createRoom(message);
      if (room === null) return "badMessage";
      if (conn.ip !== undefined) this.creators.set(room, conn.ip);
      result = room.join(conn, message.name, message.seen, player);
    } else {
      room = this.rooms.get(message.code);
      if (!room) return message.type === "resume" ? "badToken" : "notFound";
      result = message.type === "join" ? room.join(conn, message.name, message.seen, player) : room.resume(conn, message.token);
    }
    if (typeof result === "string") return result;
    // Aynı koltuğu tutan eski bağlantı (yeniden bağlanma) artık bu odaya bağlı değil.
    this.dropUnseated(room);
    this.bindings.set(conn, { room });
    return null;
  }

  /** Modül oyununda kurallar ya da kişi sayısı geçersizse null. */
  private createRoom(message: Extract<ClientMessage, { type: "create" }>): BaseRoom | null {
    const options: BaseRoomOptions = {
      code: this.uniqueCode(),
      botLevel: message.botLevel,
      turnSeconds: message.turnSeconds,
      decide: this.options.decide,
      random: this.options.random,
      token: this.options.token,
      ...(this.options.timing ? { timing: this.options.timing } : {}),
      ...(this.options.now ? { now: this.options.now } : {}),
      ...(this.options.ratings ? { ratings: this.options.ratings } : {}),
      onStart: (started) => this.options.onRoomClosedToJoin?.(started.code),
      onClose: (closed) => {
        this.options.onRoomClosedToJoin?.(closed.code);
        this.rooms.delete(closed.code);
        this.creators.delete(closed);
        for (const [conn, b] of this.bindings) if (b.room === closed) this.bindings.delete(conn);
      },
    };
    let room: BaseRoom;
    if (message.game === "king") {
      room = new Room({ ...options, rules: message.rules });
    } else {
      const module = moduleOf(message.game);
      const rules = parseRules(module.fields, message.rules);
      if (rules === null || (!module.open && !module.seats.includes(message.players))) return null;
      room = new ModuleRoom({ ...options, game: message.game, rules, players: message.players });
    }
    this.rooms.set(room.code, room);
    return room;
  }

  private uniqueCode(): string {
    for (;;) {
      const code = String(Math.floor(this.options.random() * 10 ** ROOM_CODE_LENGTH)).padStart(ROOM_CODE_LENGTH, "0");
      if (!this.rooms.has(code)) return code;
    }
  }
}
