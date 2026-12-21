/**
 * Bir odanın oyundan bağımsız kısmı: koltuklar, giriş-çıkış, kopma ve dönme, lobi → oyun → bitiş,
 * zamanlayıcılar. Oyun durumu alt sınıftadır (`room.ts` King, `moduleRoom.ts` diğer oyunlar).
 *
 * - Bağlantısı kopan oyuncu `graceMs` sonra "uzakta" sayılır: dönene kadar yerine yapay zekâ oynar.
 * - Lobide kopan oyuncunun koltuğu `lobbyGraceMs` bekler (telefonda uygulamadan çıkınca oda kapanmasın).
 * - Bağlı oyuncu kalmayınca oyun durur; oda `idleMs` sonra kapanır.
 */
import type { BotLevel, GameClientMessage as ClientMessage, ErrorCode, RoomInfo, RoomPhase, SeatStatus, ServerMessage, TurnSeconds } from "@king/protocol";
import type { BotDecider } from "./bots.js";

/** Bir istemci bağlantısı (WebSocket ya da testte sahte). */
export interface Conn {
  send(message: ServerMessage): void;
  close(): void;
}

export interface RoomTiming {
  /** Bot hamlesinden önceki gecikme aralığı. */
  readonly botMinMs: number;
  readonly botMaxMs: number;
  /** Tamamlanan el yerde bu kadar kalır (bir sonraki hamle en erken o zaman). */
  readonly trickHoldMs: number;
  /** Bağlantısı kopan oyuncunun yerine yapay zekâ bu süreden sonra geçer. */
  readonly graceMs: number;
  /** Lobide (oyun başlamadan) bağlantısı kopan oyuncunun koltuğu bu kadar bekler. */
  readonly lobbyGraceMs: number;
  /** El özetinde "hazır" beklemesi (sıra süresi açıksa); dolunca sonraki el başlar. */
  readonly readyMs: number;
  /** Bağlı oyuncu kalmayan oda bu süreden sonra kapanır. */
  readonly idleMs: number;
  /** King: kontrat seçilince ortadaki duyuru süresi; ilk kart ondan önce atılmaz (bot). */
  readonly announceMs: number;
}

/** Sesli mesaj sınırı: koltuk başına iki mesaj arası en az, ve bir dakikada en çok. */
export const VOICE_MIN_GAP_MS = 1_500;
export const VOICE_PER_MINUTE = 15;

export const DEFAULT_TIMING: RoomTiming = {
  botMinMs: 850,
  botMaxMs: 1150,
  trickHoldMs: 1300,
  graceMs: 15_000,
  lobbyGraceMs: 10 * 60_000,
  readyMs: 30_000,
  idleMs: 10 * 60_000,
  announceMs: 1_600,
};

export interface BaseRoomOptions {
  readonly code: string;
  readonly botLevel: BotLevel;
  readonly turnSeconds: TurnSeconds;
  readonly timing?: Partial<RoomTiming>;
  readonly decide: BotDecider;
  /** [0, 1); tohumlar ve gecikmeler için. */
  readonly random: () => number;
  readonly now?: () => number;
  /** Jeton üretici (128 bit onaltılık). */
  readonly token: () => string;
  readonly onClose?: (room: BaseRoom) => void;
  /** Oyun başladı: artık yeni oyuncu katılamaz. */
  readonly onStart?: (room: BaseRoom) => void;
}

export interface HumanSeat {
  readonly kind: "human";
  readonly name: string;
  token: string | null;
  conn: Conn | null;
  /** Bağlantı kopukken: yapay zekânın devralacağı zamanlayıcı. */
  graceTimer: ReturnType<typeof setTimeout> | null;
  /** Yerine yapay zekâ oynuyor (bağlantı uzun süre koptu ya da odadan çıktı). */
  away: boolean;
  left: boolean;
}

export type SeatSlot = { readonly kind: "empty" } | { readonly kind: "bot" } | HumanSeat;

const EMPTY: SeatSlot = { kind: "empty" };

export abstract class BaseRoom {
  readonly code: string;
  readonly botLevel: BotLevel;
  readonly turnSeconds: TurnSeconds;
  protected readonly timing: RoomTiming;
  protected readonly decide: BotDecider;
  protected readonly random: () => number;
  protected readonly now: () => number;
  private readonly token: () => string;
  private readonly onClose: (room: BaseRoom) => void;
  private readonly onStart: (room: BaseRoom) => void;

  protected seats: SeatSlot[];
  protected host = 0;
  protected phase: RoomPhase = "lobby";
  /** Durum her değiştiğinde artar; eski zamanlayıcı ve bot sonuçları yok sayılır. */
  protected step = 0;
  private stepTimer: ReturnType<typeof setTimeout> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  protected closed = false;
  /** Koltuk başına son sesli mesajların zamanı (hız sınırı). */
  private readonly voiceTimes = new Map<number, number[]>();

  constructor(options: BaseRoomOptions, players: number) {
    this.code = options.code;
    this.botLevel = options.botLevel;
    this.turnSeconds = options.turnSeconds;
    this.timing = { ...DEFAULT_TIMING, ...options.timing };
    this.decide = options.decide;
    this.random = options.random;
    this.now = options.now ?? Date.now;
    this.token = options.token;
    this.onClose = options.onClose ?? (() => {});
    this.onStart = options.onStart ?? (() => {});
    this.seats = Array.from({ length: players }, () => EMPTY);
  }

  // ------------------------------------------------------------ alt sınıfın oyunu

  /** Yeni parti: durumu kurar, `phase`i "playing" yapar ve gönderir. */
  protected abstract newGame(): void;
  protected abstract readonly hasGame: boolean;
  /** Karar bekleyen kimse yok mu (oyun duraklamış olabilir). */
  protected abstract readonly paused: boolean;
  /** Oyunla ilgili mesaj (hamle, hazır...). Hata kodu ya da null. */
  protected abstract gameMessage(seat: number, message: ClientMessage): ErrorCode | null;
  /** Bekleyen kararı belirler ve zamanlar. Hiçbir eylemi eşzamanlı uygulamaz. */
  protected abstract schedule(): void;
  /** `seat`teki oyuncu bağlıysa güncel görüşünü gönderir. */
  protected abstract sendGameTo(seat: number): void;
  abstract info(): RoomInfo;

  // ------------------------------------------------------------ giriş, çıkış, bağlantı

  /** Lobide ilk boş koltuğa oturur. İlk oturan kurucudur. */
  join(conn: Conn, name: string): number | ErrorCode {
    if (this.closed) return "notFound";
    if (this.phase !== "lobby") return "notAllowed";
    const seat = this.seats.findIndex((s) => s.kind === "empty");
    if (seat === -1) return "full";
    const token = this.token();
    this.seats[seat] = { kind: "human", name, token, conn, graceTimer: null, away: false, left: false };
    if (this.humans().length === 1) this.host = seat;
    conn.send({ type: "welcome", code: this.code, seat, token });
    this.connectionsChanged();
    this.sendRoom();
    if (this.hasGame) this.sendGameTo(seat);
    return seat;
  }

  /**
   * Lobide boş bir koltuğa geçiş: jeton aynı kalır, oyuncuya yeni koltukla `welcome` gider.
   * Yeni koltuk numarası ya da hata kodu.
   */
  sit(from: number, to: number): number | ErrorCode {
    if (this.closed) return "notFound";
    const slot = this.seats[from];
    if (slot?.kind !== "human" || slot.left) return "notInRoom";
    if (this.phase !== "lobby" || this.seats[to]?.kind !== "empty") return "notAllowed";
    this.seats[to] = slot;
    this.seats[from] = EMPTY;
    if (this.host === from) this.host = to;
    if (slot.conn !== null && slot.token !== null) slot.conn.send({ type: "welcome", code: this.code, seat: to, token: slot.token });
    this.sendRoom();
    return to;
  }

  /** Jetonla koltuğa dönüş. Koltuk başka bağlantıdaysa o bağlantı kapatılır. */
  resume(conn: Conn, token: string): number | ErrorCode {
    if (this.closed) return "notFound";
    const seat = this.seats.findIndex((slot) => {
      return slot.kind === "human" && !slot.left && slot.token === token;
    });
    if (seat === -1) return "badToken";
    const slot = this.seats[seat] as HumanSeat;
    if (slot.conn !== null && slot.conn !== conn) {
      slot.conn.send({ type: "closed", reason: "replaced" });
      slot.conn.close();
    }
    if (slot.graceTimer !== null) clearTimeout(slot.graceTimer);
    slot.graceTimer = null;
    slot.conn = conn;
    const wasAway = slot.away;
    slot.away = false;
    conn.send({ type: "welcome", code: this.code, seat, token });
    this.connectionsChanged();
    this.sendRoom();
    // Yerine yapay zekâ oynuyorsa ya da oyun duraklamışsa (bağlı kimse yoktu) sıra yeniden planlanır.
    if (this.phase === "playing" && (wasAway || this.paused)) this.update();
    else if (this.hasGame) this.sendGameTo(seat);
    return seat;
  }

  /** Bağlantı koptu (sunucu fark etti). Koltuk `graceMs` boyunca bekler. */
  disconnect(seat: number, conn: Conn): void {
    const slot = this.seats[seat];
    if (this.closed || slot?.kind !== "human" || slot.conn !== conn) return;
    slot.conn = null;
    if (this.phase === "lobby") {
      // Davet edilenler gelene dek oda açık kalsın: telefonda uygulamadan çıkınca bağlantı kopar.
      slot.graceTimer = setTimeout(() => this.leave(seat), this.timing.lobbyGraceMs);
    } else {
      slot.graceTimer = setTimeout(() => {
        slot.graceTimer = null;
        slot.away = true;
        this.sendRoom();
        this.schedule();
        this.sendGame();
      }, this.timing.graceMs);
    }
    this.connectionsChanged();
    this.sendRoom();
  }

  /** Odadan kesin çıkış. Lobide koltuk boşalır; oyunda yerine yapay zekâ oynar. */
  leave(seat: number): void {
    const slot = this.seats[seat];
    if (this.closed || slot?.kind !== "human") return;
    if (slot.graceTimer !== null) clearTimeout(slot.graceTimer);
    slot.graceTimer = null;
    const conn = slot.conn;
    if (this.phase === "lobby") {
      this.seats[seat] = EMPTY;
    } else {
      slot.left = true;
      slot.away = true;
      slot.token = null;
      slot.conn = null;
    }
    conn?.send({ type: "closed", reason: "left" });
    const others = this.humans().filter((s) => !(this.seats[s] as HumanSeat).left);
    if (others.length === 0 && this.phase === "lobby") {
      this.close();
      return;
    }
    if (seat === this.host && others.length > 0) this.host = others[0]!;
    this.connectionsChanged();
    this.sendRoom();
    if (this.phase === "playing") {
      this.schedule();
      this.sendGame();
    }
  }

  /** Odayı kapatır: bağlı herkese haber verilir. */
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.clearStep();
    if (this.idleTimer !== null) clearTimeout(this.idleTimer);
    for (const slot of this.seats) {
      if (slot.kind !== "human") continue;
      if (slot.graceTimer !== null) clearTimeout(slot.graceTimer);
      if (slot.conn) {
        slot.conn.send({ type: "closed", reason: "expired" });
        slot.conn.close();
      }
    }
    this.onClose(this);
  }

  /** Oyun sürüyor ve en az bir oyuncu bağlı. */
  get isPlaying(): boolean {
    return !this.closed && this.phase === "playing" && this.seats.some((s) => s.kind === "human" && s.conn !== null);
  }

  get isClosed(): boolean {
    return this.closed;
  }

  /** Lobi teklifi için: jeton bu odada oturan birinin mi, oda lobide mi ve boş koltuk var mı. */
  acceptsInviteFrom(token: string): boolean {
    if (this.closed || this.phase !== "lobby") return false;
    const member = this.seats.some((s) => s.kind === "human" && !s.left && s.token === token);
    return member && this.seats.some((s) => s.kind === "empty");
  }

  // ------------------------------------------------------------ mesajlar

  /** Odadaki oyuncunun mesajı. Hata kodu ya da null (kabul edildi). */
  handle(seat: number, message: ClientMessage): ErrorCode | null {
    if (this.closed) return "notFound";
    const slot = this.seats[seat];
    if (slot?.kind !== "human" || slot.left) return "notInRoom";
    switch (message.type) {
      case "start":
        return this.start(seat);
      case "rematch":
        return this.rematch(seat);
      case "leave":
        this.leave(seat);
        return null;
      case "voice":
        return this.voice(seat, message);
      default:
        return this.gameMessage(seat, message);
    }
  }

  /** Sesli mesajı odadaki öbür bağlı insanlara iletir (saklanmaz). Yapay zekâ koltuklarına gitmez. */
  private voice(seat: number, message: Extract<ClientMessage, { type: "voice" }>): ErrorCode | null {
    const now = this.now();
    const recent = (this.voiceTimes.get(seat) ?? []).filter((at) => now - at < 60_000);
    const last = recent[recent.length - 1];
    if ((last !== undefined && now - last < VOICE_MIN_GAP_MS) || recent.length >= VOICE_PER_MINUTE) {
      this.voiceTimes.set(seat, recent);
      return "voiceLimited";
    }
    recent.push(now);
    this.voiceTimes.set(seat, recent);
    const out: ServerMessage = { type: "voice", seat, audio: message.audio, mime: message.mime, ms: message.ms };
    this.seats.forEach((slot, other) => {
      if (other !== seat && slot.kind === "human" && !slot.left) slot.conn?.send(out);
    });
    return null;
  }

  private start(seat: number): ErrorCode | null {
    if (seat !== this.host) return "notHost";
    if (this.phase !== "lobby") return "notAllowed";
    this.seats = this.seats.map((s) => (s.kind === "empty" ? { kind: "bot" } : s));
    this.newGame();
    this.onStart(this);
    return null;
  }

  private rematch(seat: number): ErrorCode | null {
    if (seat !== this.host) return "notHost";
    if (this.phase !== "over") return "notAllowed";
    // Odadan çıkanların koltuğuna yapay zekâ oturur.
    this.seats = this.seats.map((s) => (s.kind === "human" && s.left ? { kind: "bot" } : s));
    this.newGame();
    return null;
  }

  // ------------------------------------------------------------ oyun akışı

  /** Durum değişti: sıradakini planla, herkese güncel görüşü gönder. */
  protected update(): void {
    this.schedule();
    this.sendGame();
  }

  protected clearStep(): void {
    if (this.stepTimer !== null) clearTimeout(this.stepTimer);
    this.stepTimer = null;
    this.step++;
  }

  protected later(ms: number, fn: () => void): void {
    const step = this.step;
    this.stepTimer = setTimeout(() => {
      this.stepTimer = null;
      if (step === this.step && !this.closed) fn();
    }, Math.max(0, ms));
  }

  /** Yerine yapay zekâ oynayan koltuk mu. */
  protected automated(seat: number): boolean {
    const slot = this.seats[seat]!;
    return slot.kind !== "human" || slot.away;
  }

  /** Kararı beklenen insanlar: bağlı ya da bağlantısı yeni kopmuş, uzakta değil. */
  protected activeHumans(): number[] {
    return this.indices().filter((s) => !this.automated(s));
  }

  private indices(): number[] {
    return this.seats.map((_, i) => i);
  }

  private humans(): number[] {
    return this.indices().filter((s) => this.seats[s]!.kind === "human");
  }

  protected botDelay(): number {
    const { botMinMs, botMaxMs } = this.timing;
    return botMinMs + this.random() * (botMaxMs - botMinMs);
  }

  protected seed(): number {
    return Math.floor(this.random() * 2 ** 32) >>> 0;
  }

  /** Bağlı oyuncu sayısı değişti: kimse kalmadıysa kapanma süresi başlar. */
  private connectionsChanged(): void {
    const connected = this.seats.some((s) => s.kind === "human" && s.conn !== null);
    if (connected && this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    } else if (!connected && this.idleTimer === null) {
      this.idleTimer = setTimeout(() => this.close(), this.timing.idleMs);
    }
  }

  // ------------------------------------------------------------ gönderim

  protected seatStatuses(): SeatStatus[] {
    return this.seats.map((slot): SeatStatus => {
      if (slot.kind === "human") return { kind: "human", name: slot.name, connected: slot.conn !== null, away: slot.away };
      if (slot.kind === "bot") return { kind: "bot", level: this.botLevel };
      return { kind: "empty" };
    });
  }

  protected connOf(seat: number): Conn | null {
    const slot = this.seats[seat]!;
    return slot.kind === "human" ? slot.conn : null;
  }

  protected sendRoom(): void {
    const message: ServerMessage = { type: "room", room: this.info() };
    for (const slot of this.seats) if (slot.kind === "human") slot.conn?.send(message);
  }

  protected sendGame(): void {
    this.seats.forEach((_, seat) => this.sendGameTo(seat));
  }
}
