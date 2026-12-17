/**
 * Bir oda: dört koltuk, lobi → oyun → bitiş. Oyun durumu (`GameState`) yalnız burada durur;
 * her oyuncuya yalnız kendi `viewFor(state, seat)` görüşü gider (docs/SPEC.md §11).
 *
 * Zamanlama:
 * - Sırası gelen bot (ya da yerine yapay zekâ oynayan oyuncu) kısa bir gecikmeyle oynar; el
 *   tamamlanınca kartlar yerde `trickHoldMs` kadar görünür.
 * - Sırası gelen oyuncu `turnSeconds` içinde oynamazsa onun yerine yapay zekâ oynar (tek hamle).
 * - Bağlantısı kopan oyuncu `graceMs` sonra "uzakta" sayılır: dönene kadar yerine yapay zekâ oynar.
 * - Bağlı oyuncu kalmayınca oyun durur; oda `idleMs` sonra kapanır.
 *
 * Bütün eylemler zamanlayıcıdan ya da mesajdan gelir; `schedule` hiçbir eylemi eşzamanlı uygulamaz.
 */
import {
  EngineError,
  SEATS,
  apply,
  canRequestRedeal,
  createGame,
  viewFor,
  type Action,
  type GameEvent,
  type GameState,
  type PerSeat,
  type Seat,
  type TableRules,
} from "@king/engine";
import type { BotLevel, GameClientMessage as ClientMessage, ErrorCode, RoomInfo, RoomPhase, SeatStatus, ServerMessage, TurnSeconds, WaitKind } from "@king/protocol";
import { decideNow, wantsRedeal, type BotAnswer, type BotDecider } from "./bots.js";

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
  /** El özetinde "hazır" beklemesi (sıra süresi açıksa); dolunca sonraki el başlar. */
  readonly readyMs: number;
  /** Bağlı oyuncu kalmayan oda bu süreden sonra kapanır. */
  readonly idleMs: number;
}

export const DEFAULT_TIMING: RoomTiming = {
  botMinMs: 850,
  botMaxMs: 1150,
  trickHoldMs: 1300,
  graceMs: 15_000,
  readyMs: 30_000,
  idleMs: 10 * 60_000,
};

export interface RoomOptions {
  readonly code: string;
  readonly rules: TableRules;
  readonly botLevel: BotLevel;
  readonly turnSeconds: TurnSeconds;
  readonly timing?: Partial<RoomTiming>;
  readonly decide: BotDecider;
  /** [0, 1); tohumlar ve gecikmeler için. */
  readonly random: () => number;
  readonly now?: () => number;
  /** Jeton üretici (128 bit onaltılık). */
  readonly token: () => string;
  readonly onClose?: (room: Room) => void;
  /** Oyun başladı: artık yeni oyuncu katılamaz. */
  readonly onStart?: (room: Room) => void;
}

interface HumanSeat {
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

type SeatSlot = { readonly kind: "empty" } | { readonly kind: "bot" } | HumanSeat;

const EMPTY: SeatSlot = { kind: "empty" };

export class Room {
  readonly code: string;
  readonly rules: TableRules;
  readonly botLevel: BotLevel;
  readonly turnSeconds: TurnSeconds;
  private readonly timing: RoomTiming;
  private readonly decide: BotDecider;
  private readonly random: () => number;
  private readonly now: () => number;
  private readonly token: () => string;
  private readonly onClose: (room: Room) => void;
  private readonly onStart: (room: Room) => void;

  private seats: SeatSlot[] = [EMPTY, EMPTY, EMPTY, EMPTY];
  private host: Seat = 0;
  private phase: RoomPhase = "lobby";
  private game: GameState | null = null;
  /** El özetinde "hazır" diyenler; bu dağıtımda yeniden dağıtım kararını verenler. */
  private ready = new Set<Seat>();
  private redealDecided = new Set<Seat>();
  /** Yeniden dağıtım isteyen yapay zekâ koltukları (istek kısa gecikmeyle uygulanır). */
  private redealWanted = new Set<Seat>();
  /** Tamamlanan el yerde dururken bir sonraki hamle bu zamandan önce olmaz. */
  private holdUntil = 0;
  /** Durum her değiştiğinde artar; eski zamanlayıcı ve bot sonuçları yok sayılır. */
  private step = 0;
  private stepTimer: ReturnType<typeof setTimeout> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private deadlineAt: number | null = null;
  private pending: Seat[] = [];
  private wait: WaitKind | null = null;
  private closed = false;

  constructor(options: RoomOptions) {
    this.code = options.code;
    this.rules = options.rules;
    this.botLevel = options.botLevel;
    this.turnSeconds = options.turnSeconds;
    this.timing = { ...DEFAULT_TIMING, ...options.timing };
    this.decide = options.decide;
    this.random = options.random;
    this.now = options.now ?? Date.now;
    this.token = options.token;
    this.onClose = options.onClose ?? (() => {});
    this.onStart = options.onStart ?? (() => {});
  }

  // ------------------------------------------------------------ giriş, çıkış, bağlantı

  /** Lobide ilk boş koltuğa oturur. İlk oturan kurucudur. */
  join(conn: Conn, name: string): Seat | ErrorCode {
    if (this.closed) return "notFound";
    if (this.phase !== "lobby") return "notAllowed";
    const seat = SEATS.find((s) => this.seats[s]!.kind === "empty");
    if (seat === undefined) return "full";
    const token = this.token();
    this.seats[seat] = { kind: "human", name, token, conn, graceTimer: null, away: false, left: false };
    if (this.humans().length === 1) this.host = seat;
    conn.send({ type: "welcome", code: this.code, seat, token });
    this.connectionsChanged();
    this.sendRoom();
    if (this.game) this.sendGameTo(seat, []);
    return seat;
  }

  /** Jetonla koltuğa dönüş. Koltuk başka bağlantıdaysa o bağlantı kapatılır. */
  resume(conn: Conn, token: string): Seat | ErrorCode {
    if (this.closed) return "notFound";
    const seat = SEATS.find((s) => {
      const slot = this.seats[s]!;
      return slot.kind === "human" && !slot.left && slot.token === token;
    });
    if (seat === undefined) return "badToken";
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
    if (this.phase === "playing" && (wasAway || this.pending.length === 0)) this.changed([]);
    else if (this.game) this.sendGameTo(seat, []);
    return seat;
  }

  /** Bağlantı koptu (sunucu fark etti). Koltuk `graceMs` boyunca bekler. */
  disconnect(seat: Seat, conn: Conn): void {
    const slot = this.seats[seat];
    if (this.closed || slot?.kind !== "human" || slot.conn !== conn) return;
    slot.conn = null;
    if (this.phase === "lobby") {
      // Lobide beklemeye gerek yok, ama sayfa yenilenirse aynı koltuğa dönebilsin.
      slot.graceTimer = setTimeout(() => this.leave(seat), this.timing.graceMs);
    } else {
      slot.graceTimer = setTimeout(() => {
        slot.graceTimer = null;
        slot.away = true;
        this.sendRoom();
        this.schedule();
        this.sendGame([]);
      }, this.timing.graceMs);
    }
    this.connectionsChanged();
    this.sendRoom();
  }

  /** Odadan kesin çıkış. Lobide koltuk boşalır; oyunda yerine yapay zekâ oynar. */
  leave(seat: Seat): void {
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
      this.sendGame([]);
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
  handle(seat: Seat, message: ClientMessage): ErrorCode | null {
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
      case "selectContract":
        return this.humanAction(seat, { type: "selectContract", seat, contract: message.contract, trump: message.trump });
      case "playCard":
        return this.humanAction(seat, { type: "playCard", seat, card: message.card });
      case "requestRedeal":
        if (!this.game || !this.redealOpen(seat)) return "notAllowed";
        return this.applyAction({ type: "requestRedeal", seat }) ? null : "notAllowed";
      case "keepHand":
        if (!this.game || !this.redealOpen(seat)) return "notAllowed";
        this.redealDecided.add(seat);
        this.changed([]);
        return null;
      case "ready":
        if (this.game?.phase !== "handComplete") return "notAllowed";
        this.ready.add(seat);
        this.changed([]);
        return null;
      default:
        return "notAllowed";
    }
  }

  private start(seat: Seat): ErrorCode | null {
    if (seat !== this.host) return "notHost";
    if (this.phase !== "lobby") return "notAllowed";
    this.seats = this.seats.map((s) => (s.kind === "empty" ? { kind: "bot" } : s));
    this.newGame();
    this.onStart(this);
    return null;
  }

  private rematch(seat: Seat): ErrorCode | null {
    if (seat !== this.host) return "notHost";
    if (this.phase !== "over") return "notAllowed";
    // Odadan çıkanların koltuğuna yapay zekâ oturur.
    this.seats = this.seats.map((s) => (s.kind === "human" && s.left ? { kind: "bot" } : s));
    this.newGame();
    return null;
  }

  private newGame(): void {
    const { state, events } = createGame(this.rules, { seed: this.seed(), firstSelector: this.host });
    this.game = state;
    this.phase = "playing";
    this.ready.clear();
    this.redealDecided.clear();
    this.redealWanted.clear();
    this.holdUntil = 0;
    this.sendRoom();
    this.changed(events);
  }

  private humanAction(seat: Seat, action: Action): ErrorCode | null {
    if (this.phase !== "playing" || this.wait !== "turn" || !this.pending.includes(seat)) return "notAllowed";
    return this.applyAction(action) ? null : "notAllowed";
  }

  // ------------------------------------------------------------ oyun akışı

  /** Eylemi uygular; motor reddederse false. */
  private applyAction(action: Action): boolean {
    if (!this.game) return false;
    let result: { state: GameState; events: readonly GameEvent[] };
    try {
      result = apply(this.game, action);
    } catch (error) {
      if (error instanceof EngineError) return false;
      throw error;
    }
    this.game = result.state;
    for (const event of result.events) {
      if (event.type === "handDealt") {
        this.ready.clear();
        this.redealDecided.clear();
        this.redealWanted.clear();
      }
      if (event.type === "trickWon") this.holdUntil = this.now() + this.timing.trickHoldMs;
    }
    if (this.game.phase === "gameOver") {
      this.phase = "over";
      this.sendRoom();
    }
    this.changed(result.events);
    return true;
  }

  /** Durum değişti: sıradakini planla, herkese güncel görüşü gönder. */
  private changed(events: readonly GameEvent[]): void {
    this.schedule();
    this.sendGame(events);
  }

  private clearStep(): void {
    if (this.stepTimer !== null) clearTimeout(this.stepTimer);
    this.stepTimer = null;
    this.step++;
  }

  private later(ms: number, fn: () => void): void {
    const step = this.step;
    this.stepTimer = setTimeout(() => {
      this.stepTimer = null;
      if (step === this.step && !this.closed) fn();
    }, Math.max(0, ms));
  }

  /** Bekleyen kararı belirler ve zamanlar. Hiçbir eylemi eşzamanlı uygulamaz. */
  private schedule(): void {
    this.clearStep();
    this.deadlineAt = null;
    this.pending = [];
    this.wait = null;
    const game = this.game;
    if (this.closed || this.phase !== "playing" || game === null) return;
    // Bağlı kimse yoksa oyun durur (boşuna hesap yapılmaz); biri dönünce sürer.
    if (!this.seats.some((s) => s.kind === "human" && s.conn !== null)) return;
    const now = this.now();
    const hold = Math.max(0, this.holdUntil - now);

    if (game.phase === "handComplete") {
      const waiting = this.activeHumans().filter((s) => !this.ready.has(s));
      if (waiting.length === 0) {
        this.later(0, () => this.applyAction({ type: "nextHand" }));
        return;
      }
      this.pending = waiting;
      this.wait = "ready";
      if (this.turnSeconds > 0) {
        this.deadlineAt = now + this.timing.readyMs;
        this.later(this.timing.readyMs, () => this.applyAction({ type: "nextHand" }));
      }
      return;
    }

    // Koz elinde zayıf eli olanlar ilk karttan önce yeniden dağıtım isteyebilir.
    for (const seat of SEATS) {
      if (!canRequestRedeal(game, seat) || !this.automated(seat)) continue;
      if (!this.redealDecided.has(seat) && !this.redealWanted.has(seat)) {
        if (wantsRedeal(viewFor(game, seat), this.botLevel, this.seed())) this.redealWanted.add(seat);
        else this.redealDecided.add(seat);
      }
      if (this.redealWanted.has(seat)) {
        this.later(Math.max(hold, this.botDelay()), () => this.applyAction({ type: "requestRedeal", seat }));
        return;
      }
    }
    const deciding = this.redealPending();
    if (deciding.length > 0) {
      this.pending = deciding;
      this.wait = "redeal";
      if (this.turnSeconds > 0) {
        const ms = hold + this.turnSeconds * 1000;
        this.deadlineAt = now + ms;
        this.later(ms, () => {
          for (const s of deciding) this.redealDecided.add(s);
          this.changed([]);
        });
      }
      return;
    }

    const actor = game.phase === "select" ? game.selector : game.turn;
    if (actor === null) return;
    this.pending = [actor];
    this.wait = "turn";
    if (this.automated(actor)) {
      this.later(Math.max(hold, this.botDelay()), () => this.runBot(actor));
    } else if (this.turnSeconds > 0) {
      const ms = hold + this.turnSeconds * 1000;
      this.deadlineAt = now + ms;
      this.later(ms, () => this.runBot(actor));
    }
  }

  /** Yapay zekâ `seat` için karar verir (bot, uzaktaki oyuncu ya da süresi dolan oyuncu). */
  private runBot(seat: Seat): void {
    const game = this.game;
    if (!game) return;
    const step = this.step;
    const request = { view: viewFor(game, seat), level: this.botLevel, seed: this.seed() };
    const settle = (answer: BotAnswer) => {
      if (step !== this.step || this.closed) return;
      if (!this.applyAction({ ...answer, seat })) this.applyAction({ ...decideNow({ ...request, level: "easy" }), seat });
    };
    this.decide(request).then(settle, () => settle(decideNow({ ...request, level: "easy" })));
  }

  /** Bu dağıtımda yeniden dağıtım kararı beklenen (bağlı ya da bekleme süresindeki) oyuncular. */
  private redealPending(): Seat[] {
    const game = this.game;
    if (!game) return [];
    return SEATS.filter((s) => !this.redealDecided.has(s) && canRequestRedeal(game, s) && !this.automated(s));
  }

  private redealOpen(seat: Seat): boolean {
    return this.redealPending().includes(seat);
  }

  /** Yerine yapay zekâ oynayan koltuk mu. */
  private automated(seat: Seat): boolean {
    const slot = this.seats[seat]!;
    return slot.kind !== "human" || slot.away;
  }

  /** Kararı beklenen insanlar: bağlı ya da bağlantısı yeni kopmuş, uzakta değil. */
  private activeHumans(): Seat[] {
    return SEATS.filter((s) => !this.automated(s));
  }

  private humans(): Seat[] {
    return SEATS.filter((s) => this.seats[s]!.kind === "human");
  }

  private botDelay(): number {
    const { botMinMs, botMaxMs } = this.timing;
    return botMinMs + this.random() * (botMaxMs - botMinMs);
  }

  private seed(): number {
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

  info(): RoomInfo {
    const seats = this.seats.map((slot): SeatStatus => {
      if (slot.kind === "human") return { kind: "human", name: slot.name, connected: slot.conn !== null, away: slot.away };
      if (slot.kind === "bot") return { kind: "bot", level: this.botLevel };
      return { kind: "empty" };
    }) as unknown as PerSeat<SeatStatus>;
    return {
      code: this.code,
      phase: this.phase,
      host: this.host,
      seats,
      rules: this.rules,
      botLevel: this.botLevel,
      turnSeconds: this.turnSeconds,
    };
  }

  private sendRoom(): void {
    const message: ServerMessage = { type: "room", room: this.info() };
    for (const slot of this.seats) if (slot.kind === "human") slot.conn?.send(message);
  }

  private sendGame(events: readonly GameEvent[]): void {
    for (const seat of SEATS) this.sendGameTo(seat, events);
  }

  private sendGameTo(seat: Seat, events: readonly GameEvent[]): void {
    const slot = this.seats[seat]!;
    if (slot.kind !== "human" || slot.conn === null || this.game === null) return;
    slot.conn.send({
      type: "game",
      view: viewFor(this.game, seat),
      events,
      timerMs: this.deadlineAt === null ? null : Math.max(0, this.deadlineAt - this.now()),
      pending: this.pending,
      wait: this.wait,
    });
  }
}
