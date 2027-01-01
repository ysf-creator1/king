/**
 * King odası. Oyun durumu (`GameState`) yalnız burada durur; her oyuncuya yalnız kendi
 * `viewFor(state, seat)` görüşü gider (docs/SPEC.md §11). Ortak kısım: `baseRoom.ts`.
 *
 * Zamanlama:
 * - Sırası gelen bot (ya da yerine yapay zekâ oynayan oyuncu) kısa bir gecikmeyle oynar; el
 *   tamamlanınca kartlar yerde `trickHoldMs` kadar görünür.
 * - Sırası gelen oyuncu `turnSeconds` içinde oynamazsa onun yerine yapay zekâ oynar; üst üste iki
 *   kez olursa oyuncu dönene dek yapay zekâ oynar. Süre "Yok" olsa da 2 dk sonra yapay zekâ oynar.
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
import type { GameClientMessage as ClientMessage, ErrorCode, RoomInfo, SeatStatus, WaitKind } from "@king/protocol";
import { BaseRoom, NO_LIMIT_CAP_SECONDS, type BaseRoomOptions } from "./baseRoom.js";
import { placesOf } from "./ratings.js";
import { decideNow, wantsRedeal, type BotAnswer } from "./bots.js";

export { DEFAULT_TIMING, type Conn, type RoomTiming } from "./baseRoom.js";

/** Kontrat ve koz seçerken sıra süresinin katı (kullanıcı kararı, 1.1.2027): kart atmaktan uzun düşünülür. */
export const SELECT_TIME_FACTOR = 4;

export interface RoomOptions extends BaseRoomOptions {
  readonly rules: TableRules;
}

export class Room extends BaseRoom {
  readonly kind = "king" as const;
  readonly rules: TableRules;
  private game: GameState | null = null;
  /** Son güncellemenin olayları (animasyon için). */
  private events: readonly GameEvent[] = [];
  /** El özetinde "hazır" diyenler; bu dağıtımda yeniden dağıtım kararını verenler. */
  private ready = new Set<number>();
  private redealDecided = new Set<number>();
  /** Yeniden dağıtım isteyen yapay zekâ koltukları (istek kısa gecikmeyle uygulanır). */
  private redealWanted = new Set<number>();
  /** Tamamlanan el yerde dururken bir sonraki hamle bu zamandan önce olmaz. */
  private holdUntil = 0;
  private deadlineAt: number | null = null;
  private pending: Seat[] = [];
  private wait: WaitKind | null = null;

  constructor(options: RoomOptions) {
    super(options, SEATS.length);
    this.rules = options.rules;
  }

  protected get hasGame(): boolean {
    return this.game !== null;
  }

  protected get paused(): boolean {
    return this.pending.length === 0;
  }

  protected gameMessage(at: number, message: ClientMessage): ErrorCode | null {
    const seat = at as Seat;
    switch (message.type) {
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
        if (this.ready.has(seat)) return null;
        this.ready.add(seat);
        this.changed([]);
        return null;
      default:
        return "notAllowed";
    }
  }

  protected newGame(): void {
    const { state, events } = createGame(this.rules, { seed: this.seed(), firstSelector: this.host as Seat });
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
      if (event.type === "contractSelected") this.holdUntil = this.now() + this.timing.announceMs;
    }
    if (this.game.phase === "gameOver") {
      this.phase = "over";
      const final = viewFor(this.game, 0);
      const best = Math.max(...final.totals);
      const winners = final.kingBy !== null ? [final.kingBy] : SEATS.filter((s) => final.totals[s] === best);
      // King yapan partiyi puana bakılmadan kazanır; öbürleri berabere.
      const scores = final.kingBy !== null ? SEATS.map((s) => (s === final.kingBy ? 1 : 0)) : final.totals;
      this.recordResult(winners, placesOf(scores, winners, (s) => s));
      this.sendRoom();
    }
    this.changed(result.events);
    return true;
  }

  /** Durum değişti: sıradakini planla, herkese güncel görüşü gönder. */
  private changed(events: readonly GameEvent[]): void {
    this.events = events;
    this.update();
    this.events = [];
  }

  /** Bekleyen kararı belirler ve zamanlar. Hiçbir eylemi eşzamanlı uygulamaz. */
  protected schedule(): void {
    this.clearStep();
    this.deadlineAt = null;
    this.pending = [];
    this.wait = null;
    const game = this.game;
    if (this.closed || this.phase !== "playing" || game === null) return;
    // Ara verildiyse ya da bağlı kimse yoksa oyun durur (boşuna hesap yapılmaz); dönünce sürer.
    if (this.halted || !this.seats.some((s) => s.kind === "human" && s.conn !== null)) return;
    const now = this.now();
    const hold = Math.max(0, this.holdUntil - now);

    if (game.phase === "handComplete") {
      const waiting = this.activeHumans().filter((s) => !this.ready.has(s)) as Seat[];
      if (waiting.length === 0) {
        this.later(0, () => this.applyAction({ type: "nextHand" }));
        return;
      }
      this.pending = waiting;
      this.wait = "ready";
      this.endTurnWindow();
      const ms = this.readyWindowMs();
      if (this.turnSeconds > 0) this.deadlineAt = now + ms;
      this.later(ms, () => this.applyAction({ type: "nextHand" }));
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
      const ms = hold + (this.turnSeconds > 0 ? this.turnSeconds : NO_LIMIT_CAP_SECONDS) * 1000;
      if (this.turnSeconds > 0) this.deadlineAt = now + ms;
      this.later(ms, () => {
        for (const s of deciding) this.redealDecided.add(s);
        this.changed([]);
      });
      return;
    }

    const actor = game.phase === "select" ? game.selector : game.turn;
    if (actor === null) return;
    this.pending = [actor];
    this.wait = "turn";
    if (this.automated(actor)) {
      this.endTurnWindow();
      this.later(Math.max(hold, this.botDelay()), () => this.runBot(actor));
      return;
    }
    const turn = this.turnWindow(actor, hold, game.phase === "select" ? SELECT_TIME_FACTOR : 1);
    if (turn.shown) this.deadlineAt = now + turn.ms;
    this.later(turn.ms, () => {
      if (!turn.expired) this.timedOut(actor);
      this.runBot(actor);
    });
  }

  /** Yapay zekâ `seat` için karar verir (bot, uzaktaki oyuncu ya da süresi dolan oyuncu). */
  private runBot(seat: Seat): void {
    const game = this.game;
    if (!game) return;
    const step = this.step;
    const request = { game: "king" as const, view: viewFor(game, seat), level: this.botLevel, seed: this.seed() };
    const settle = (answer: BotAnswer) =>
      this.guard(() => {
        if (step !== this.step || this.closed) return;
        if (this.applyAction({ ...answer, seat })) return;
        if (!this.applyAction({ ...decideNow({ ...request, level: "easy" }), seat })) throw new Error("Bot geçerli hamle bulamadı (king)");
      });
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

  // ------------------------------------------------------------ gönderim

  info(): RoomInfo {
    return {
      game: "king",
      code: this.code,
      phase: this.phase,
      host: this.host,
      seats: this.seatStatuses() as unknown as PerSeat<SeatStatus>,
      rules: this.rules,
      botLevel: this.botLevel,
      turnSeconds: this.turnSeconds,
      ...this.extraInfo(),
    };
  }

  protected sendGameTo(at: number): void {
    const conn = this.connOf(at);
    if (conn === null || this.game === null) return;
    conn.send({
      type: "game",
      view: viewFor(this.game, at as Seat),
      events: this.events,
      timerMs: this.deadlineAt === null ? null : Math.max(0, this.deadlineAt - this.now()),
      pending: this.pending,
      wait: this.wait,
    });
  }
}
