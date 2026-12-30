/**
 * King dışındaki oyunların odası: oyunu `@king/games` modülünden tanır. Durum yalnız burada durur,
 * oyuncuya `viewFor` görüşü gider. Zamanlama King odasıyla aynıdır: bot kısa gecikmeyle oynar, süresi
 * dolan oyuncunun sırasını yapay zekâ bitirir (üst üste iki kez olursa oyuncu dönene dek yapay zekâ
 * oynar), el sonunda "hazır" beklenir.
 */
import { IllegalMove, holdFactor } from "@king/games";
import type { GameClientMessage as ClientMessage, ErrorCode, ModuleGameKind, ModuleRules, RoomInfo } from "@king/protocol";
import { BaseRoom, CROWD, CROWD_SEND_MS, type BaseRoomOptions } from "./baseRoom.js";
import { placesOf } from "./ratings.js";
import { decideModule, moduleOf, type ModuleBotRequest } from "./bots.js";

/** Gerçek zamanlı oyunda oynayan insan kalmayınca kalan botlar bu kadar hızlanır. */
const LIVE_FAST_FORWARD = 8;

export interface ModuleRoomOptions extends BaseRoomOptions {
  readonly game: ModuleGameKind;
  readonly rules: ModuleRules;
  readonly players: number;
}

export class ModuleRoom extends BaseRoom {
  readonly game: ModuleGameKind;
  readonly kind: ModuleGameKind;
  readonly rules: ModuleRules;
  private readonly module;
  private state: unknown = null;
  private ready = new Set<number>();
  private holdUntil = 0;
  private deadlineAt: number | null = null;
  private pending: readonly number[] = [];
  private wait: "turn" | "ready" | null = null;
  /** Gerçek zamanlı oyunda sürenin en son işlendiği an; oyun duruyorsa null. */
  private liveAt: number | null = null;
  private liveRate = 1;
  /** Bu odada sorulanlar (`GameModule.question`), eskiden yeniye. */
  private readonly asked = new Set<string>();
  protected override readonly openMax: number | null;
  /** Herkese giden son görüşün aşaması; kalabalıkta aynı aşamadaki değişiklikler toplu gider. */
  private sentStage: string | null = null;
  private crowdTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: ModuleRoomOptions) {
    // Açık odada koltuklar gelenlerle eklenir.
    super(options, moduleOf(options.game).open ? 0 : options.players);
    this.game = options.game;
    this.kind = options.game;
    this.rules = options.rules;
    this.module = moduleOf(options.game);
    this.openMax = this.module.open?.max ?? null;
  }

  protected get hasGame(): boolean {
    return this.state !== null;
  }

  protected get paused(): boolean {
    return this.pending.length === 0;
  }

  protected newGame(): void {
    this.state = this.module.create(this.rules, this.seats.length, this.seed(), this.recent());
    this.phase = "playing";
    this.ready.clear();
    this.holdUntil = 0;
    this.liveAt = null;
    this.sendRoom();
    this.update();
  }

  /**
   * Yeni oyunda sorulmayacaklar: masadakilerin yakında gördükleri ve bu odada sorulanlar. Hepsi tükenirse en az
   * kişinin gördüğü (eşitse eski olan) önce kullanılsın diye öyle sıralanır; odada sorulanı herkes görmüştür.
   */
  private recent(): string[] {
    const seen = new Map<string, number>();
    for (const slot of this.seats) if (slot.kind === "human") for (const key of slot.seen) if (!this.asked.has(key)) seen.set(key, (seen.get(key) ?? 0) + 1);
    return [...[...seen].sort((a, b) => a[1] - b[1]).map(([key]) => key), ...this.asked];
  }

  /** Kalabalık odada aynı aşamadaki değişiklikler (biri buldu, pas dedi) saniyede bir toplu gider. */
  protected override sendGame(): void {
    const stage = this.module.live?.stage(this.state) ?? null;
    if (this.module.question) this.asked.add(this.module.question(this.module.viewFor(this.state, 0)));
    if (this.seats.length > CROWD && stage !== null && stage === this.sentStage) {
      this.crowdTimer ??= setTimeout(() => this.guard(() => this.sendAll()), CROWD_SEND_MS);
      return;
    }
    this.sentStage = stage;
    this.sendAll();
  }

  private sendAll(): void {
    if (this.crowdTimer !== null) clearTimeout(this.crowdTimer);
    this.crowdTimer = null;
    if (!this.closed) super.sendGame();
  }

  protected gameMessage(seat: number, message: ClientMessage): ErrorCode | null {
    switch (message.type) {
      case "move": {
        const move = this.module.parseMove(message.move);
        if (move === null) return "badMessage";
        if (this.phase !== "playing" || this.wait !== "turn" || !this.pending.includes(seat)) return "notAllowed";
        if (!this.applyMove(seat, move)) return "notAllowed";
        // Toplu gönderim bekliyorsa hamleyi yapan kendi sonucunu hemen görür.
        if (this.crowdTimer !== null) this.sendGameTo(seat);
        return null;
      }
      case "ready":
        if (this.state === null || this.module.phase(this.state) !== "roundOver") return "notAllowed";
        // Aynı "hazır" tekrar gelirse herkese görüş yeniden gönderilmez.
        if (this.ready.has(seat)) return null;
        this.ready.add(seat);
        this.update();
        return null;
      default:
        return "notAllowed";
    }
  }

  /** Hamleyi uygular; modül reddederse false. */
  private applyMove(seat: number, move: unknown): boolean {
    const before = this.synced();
    try {
      this.state = this.module.apply(before, seat, move);
    } catch (error) {
      if (error instanceof IllegalMove) {
        // Gerçek zamanlıda hamle reddedilse de geçen süre işlenir (süre tam o anda dolmuş olabilir).
        if (this.module.live && before !== this.state) {
          this.state = before;
          this.settled();
        }
        return false;
      }
      throw error;
    }
    const hold = holdFactor(this.module, before, this.state);
    if (hold > 0) this.holdUntil = this.now() + hold * this.timing.trickHoldMs * (this.module.pace ?? 1);
    this.settled();
    return true;
  }

  /** Durum değişti: oyun bittiyse oda da biter, herkese yeni görüş gider. */
  private settled(): void {
    if (this.module.phase(this.state) === "over") {
      this.phase = "over";
      const { scores, winners } = this.module.viewFor(this.state, 0) as { scores: readonly number[]; winners?: readonly number[] | null };
      this.recordResult(winners ?? [], placesOf(scores, winners ?? [], (seat) => this.teamOf(seat)));
      this.sendRoom();
    }
    this.update();
  }

  /** Gerçek zamanlı oyunda son işlemden beri geçen süre işlenmiş durum; öbür oyunlarda durumun kendisi. */
  private synced(): unknown {
    const live = this.module.live;
    if (!live || this.liveAt === null) return this.state;
    const now = this.now();
    const ms = (now - this.liveAt) * this.liveRate;
    this.liveAt = now;
    return live.advance(this.state, ms);
  }

  /**
   * Gerçek zamanlı oyun: herkes aynı anda oynar, sıra süresi yoktur. Ya süre bir şey değiştirir ya da bir bot
   * hamlesini yapar. Oynayan insan kalmadıysa (hepsi buldu ya da geçti) botlar hızlanır.
   */
  private scheduleLive(live: NonNullable<typeof this.module.live>): void {
    const acting = this.module.acting(this.state);
    this.pending = acting;
    this.wait = "turn";
    this.endTurnWindow();
    this.liveAt = this.now();
    this.liveRate = acting.length === 0 || acting.some((s) => !this.automated(s)) ? 1 : LIVE_FAST_FORWARD;
    const open = this.module.open;
    if (open) {
      // Masada olmayanlar yarışı bekletmez: hepsinin yerine birlikte pas geçilir.
      const absent = acting.filter((s) => this.seats[s]!.kind === "human" && this.automated(s));
      if (absent.length > 0) {
        this.later(0, () => {
          let state = this.synced();
          for (const seat of absent) if (this.module.acting(state).includes(seat)) state = this.module.apply(state, seat, open.sitOut(state));
          this.state = state;
          this.settled();
        });
        return;
      }
    }
    let wait = live.wakeIn(this.state);
    let bot: number | null = null;
    for (const seat of acting) {
      const ms = this.automated(seat) ? live.botIn(this.state, seat, this.botLevel === "expert" ? "hard" : this.botLevel) : null;
      if (ms !== null && (wait === null || ms <= wait)) [wait, bot] = [ms, seat];
    }
    if (wait === null) return;
    this.later(Math.ceil(wait / this.liveRate), () => {
      this.state = this.synced();
      if (bot !== null && this.module.acting(this.state).includes(bot)) this.runBot(bot);
      else this.settled();
    });
  }

  protected override teamOf(seat: number): number {
    return (this.module.partnered?.(this.rules as never, this.seats.length) ?? false) ? seat % 2 : seat;
  }

  private nextRound(): void {
    this.state = this.module.next(this.state);
    this.ready.clear();
    this.holdUntil = 0;
    this.update();
  }

  protected schedule(): void {
    this.clearStep();
    this.deadlineAt = null;
    this.pending = [];
    this.wait = null;
    if (this.closed || this.phase !== "playing" || this.state === null) return;
    // Ara verildiyse ya da bağlı kimse yoksa oyun durur; dönünce sürer (gerçek zamanlı oyunda süre de durur).
    if (this.halted || !this.seats.some((s) => s.kind === "human" && s.conn !== null)) {
      if (this.liveAt !== null) this.state = this.synced();
      this.liveAt = null;
      return;
    }
    if (this.module.live && this.module.phase(this.state) === "play") {
      // Araya giren olay (biri koptu, döndü) süreyi sıfırlamasın.
      if (this.liveAt !== null) this.state = this.synced();
      if (this.module.phase(this.state) === "over") return this.settled();
      return this.scheduleLive(this.module.live);
    }
    const now = this.now();

    if (this.module.phase(this.state) === "roundOver") {
      const waiting = this.activeHumans().filter((s) => !this.ready.has(s));
      if (waiting.length === 0) {
        this.later(0, () => this.nextRound());
        return;
      }
      this.pending = waiting;
      this.wait = "ready";
      this.endTurnWindow();
      const ms = this.readyWindowMs();
      if (this.turnSeconds > 0) this.deadlineAt = now + ms;
      this.later(ms, () => this.nextRound());
      return;
    }

    const acting = this.module.acting(this.state);
    const actor = acting[0];
    if (actor === undefined) return;
    this.pending = acting;
    this.wait = "turn";
    const hold = Math.max(0, this.holdUntil - now);
    const bot = acting.find((s) => this.automated(s));
    if (bot !== undefined) {
      this.endTurnWindow();
      this.later(Math.max(hold, this.botDelay() * (this.module.pace ?? 1)), () => this.runBot(bot));
      return;
    }
    const turn = this.turnWindow(actor, hold);
    if (turn.shown) this.deadlineAt = now + turn.ms;
    this.later(turn.ms, () => {
      if (!turn.expired) this.timedOut(actor);
      this.runBot(actor);
    });
  }

  private runBot(seat: number): void {
    const step = this.step;
    const request: ModuleBotRequest = { game: this.game, view: this.module.viewFor(this.state, seat), level: this.botLevel, seed: this.seed() };
    const settle = (move: unknown) =>
      this.guard(() => {
        if (step !== this.step || this.closed) return;
        if (this.applyMove(seat, move)) return;
        // Botun hamlesi reddedildi: yedek "Kolay" hamle; o da olmazsa masa donmasın, oda kapanır.
        if (!this.applyMove(seat, decideModule({ ...request, level: "easy" }))) throw new Error(`Bot geçerli hamle bulamadı (${this.game})`);
      });
    this.decide(request).then(settle, () => settle(decideModule({ ...request, level: "easy" })));
  }

  info(): RoomInfo {
    return {
      game: this.game,
      code: this.code,
      phase: this.phase,
      host: this.host,
      seats: this.seatStatuses(),
      rules: this.rules,
      botLevel: this.botLevel,
      turnSeconds: this.turnSeconds,
      ...this.extraInfo(),
    };
  }

  protected sendGameTo(seat: number): void {
    const conn = this.connOf(seat);
    if (conn === null || this.state === null) return;
    // Gerçek zamanlı oyunda görüş, gönderildiği andaki süreyi taşır (yeniden bağlanan geride kalmasın).
    if (this.phase === "playing") this.state = this.synced();
    conn.send({
      type: "table",
      view: this.module.viewFor(this.state, seat) as Readonly<Record<string, unknown>>,
      timerMs: this.deadlineAt === null ? null : Math.max(0, this.deadlineAt - this.now()),
      pending: this.pending,
      wait: this.wait,
    });
  }
}
