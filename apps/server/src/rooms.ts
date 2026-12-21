/**
 * Odaları ve bağlantı → koltuk eşlemesini tutar; doğrulanmış istemci mesajlarını yönlendirir.
 * Oda durumu yalnız bellekte (SPEC §11: ilk sürüm, kalıcı veri yok).
 */
import { PROTOCOL_VERSION, ROOM_CODE_LENGTH, type GameClientMessage as ClientMessage, type ErrorCode } from "@king/protocol";
import { parseRules } from "@king/games";
import type { BaseRoom, BaseRoomOptions, Conn, RoomTiming } from "./baseRoom.js";
import { moduleOf, type BotDecider } from "./bots.js";
import { ModuleRoom } from "./moduleRoom.js";
import { Room } from "./room.js";

export interface ManagerOptions {
  readonly decide: BotDecider;
  readonly random: () => number;
  readonly token: () => string;
  readonly maxRooms?: number;
  readonly timing?: Partial<RoomTiming>;
  readonly now?: () => number;
  /** Oda artık yeni oyuncu almıyor (kapandı ya da oyun başladı): lobideki çağrılar düşer. */
  readonly onRoomClosedToJoin?: (code: string) => void;
}

interface Binding {
  readonly room: BaseRoom;
  seat: number;
}

export class RoomManager {
  private readonly rooms = new Map<string, BaseRoom>();
  private readonly bindings = new Map<Conn, Binding>();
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

  /** Doğrulanmış mesajı işler; hata olursa bağlantıya `error` gönderir. */
  message(conn: Conn, message: ClientMessage): void {
    const error = this.route(conn, message);
    if (error !== null) conn.send({ type: "error", code: error });
  }

  /** Bağlantı kapandı. */
  disconnect(conn: Conn): void {
    const binding = this.bindings.get(conn);
    if (!binding) return;
    this.bindings.delete(conn);
    binding.room.disconnect(binding.seat, conn);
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
        // Bir bağlantı tek koltukta oturur; başka odaya geçmek için önce çıkılır.
        if (binding && !binding.room.isClosed) return "notAllowed";
        if (binding) this.bindings.delete(conn);
        return this.enter(conn, message);
      }
      case "sit": {
        if (!binding) return "notInRoom";
        const seat = binding.room.sit(binding.seat, message.seat);
        if (typeof seat === "string") return seat;
        binding.seat = seat;
        return null;
      }
      default: {
        if (!binding) return "notInRoom";
        if (message.type === "leave") this.bindings.delete(conn);
        return binding.room.handle(binding.seat, message);
      }
    }
  }

  private enter(conn: Conn, message: Extract<ClientMessage, { type: "create" | "join" | "resume" }>): ErrorCode | null {
    let room: BaseRoom | null | undefined;
    let result: number | ErrorCode;
    if (message.type === "create") {
      if (this.rooms.size >= (this.options.maxRooms ?? 500)) return "serverFull";
      room = this.createRoom(message);
      if (room === null) return "badMessage";
      result = room.join(conn, message.name);
    } else {
      room = this.rooms.get(message.code);
      if (!room) return message.type === "resume" ? "badToken" : "notFound";
      result = message.type === "join" ? room.join(conn, message.name) : room.resume(conn, message.token);
    }
    if (typeof result === "string") return result;
    // Aynı koltuğu tutan eski bağlantı (yeniden bağlanma) artık bu odaya bağlı değil.
    for (const [other, b] of this.bindings) if (b.room === room && b.seat === result) this.bindings.delete(other);
    this.bindings.set(conn, { room, seat: result });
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
      onStart: (started) => this.options.onRoomClosedToJoin?.(started.code),
      onClose: (closed) => {
        this.options.onRoomClosedToJoin?.(closed.code);
        this.rooms.delete(closed.code);
        for (const [conn, b] of this.bindings) if (b.room === closed) this.bindings.delete(conn);
      },
    };
    let room: BaseRoom;
    if (message.game === "king") {
      room = new Room({ ...options, rules: message.rules });
    } else {
      const module = moduleOf(message.game);
      const rules = parseRules(module.fields, message.rules);
      if (rules === null || !module.seats.includes(message.players)) return null;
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
