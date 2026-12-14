/**
 * Uygulama durumu (Zustand): ekran, etkin oturum, zamanlama ve kayıt.
 * Oyun kuralları motorda, kararlar `session.ts` içinde; burada yalnız "ne zaman" var.
 */
import type { Difficulty } from "@king/ai";
import {
  CLASSIC_RULES,
  viewFor,
  type Action,
  type CardId,
  type ContractKind,
  type GameEvent,
  type PerSeat,
  type Seat,
  type SelectionMode,
  type Suit,
  type TrickPlay,
} from "@king/engine";
import { createStore, type StoreApi } from "zustand/vanilla";
import { strings } from "../i18n";
import {
  HUMAN_SEAT,
  applyAction,
  applyBotDecision,
  botDecision,
  isGameSession,
  newSession,
  type BotDecision,
  type GameSession,
  type SeatInfo,
  type StepResult,
} from "./session";
import type { SaveSlot } from "./saveSlot";
import { loadSettings, saveSettings, timingFor, type Settings } from "./settings";

export type Screen = "menu" | "newGame" | "table";

/** Tamamlanmış, toplanmayı bekleyen el (animasyon için yerde tutulur). */
export interface HeldTrick {
  readonly plays: readonly TrickPlay[];
  readonly winner: Seat;
  readonly trickIndex: number;
}

/** Plakada kısa süre görünen puan değişimi (örn. −30). */
export interface ScoreFlash {
  readonly id: number;
  readonly deltas: PerSeat<number>;
}

/** Sağdaki (1.), karşıdaki (2.) ve soldaki (3.) rakibin seviyeleri. */
export type OpponentLevels = readonly [Difficulty, Difficulty, Difficulty];

export interface NewGameOptions {
  readonly selectionMode: SelectionMode;
  readonly levels: OpponentLevels;
}

/**
 * Bot kararını hesaplayan işlev. Eşzamanlı (testler, Worker yoksa) ya da Promise döner
 * (Web Worker: Ekstra zor hesabı arayüzü dondurmasın; docs/AI.md §2).
 */
export type BotDecider = (session: GameSession) => BotDecision | null | Promise<BotDecision | null>;

export interface GameStoreState {
  readonly screen: Screen;
  /** Kayıt okundu mu (ana menüdeki "devam et" kartı bundan sonra görünür). */
  readonly loaded: boolean;
  /** Kaydedilmiş, bitmemiş oyun. */
  readonly saved: GameSession | null;
  /** Masadaki oyun. */
  readonly session: GameSession | null;
  readonly heldTrick: HeldTrick | null;
  readonly flash: ScoreFlash | null;
  /** Yeniden dağıtım önerisini insan geri çevirdi mi (bu dağıtım için anahtar). */
  readonly redealDeclined: string | null;
  readonly settings: Settings;

  /** Kaydı okur (ana menüdeki "devam et" kartı için). */
  init(): void;
  goTo(screen: Screen): void;
  startGame(options: NewGameOptions): void;
  continueGame(): void;
  playCard(card: CardId): void;
  selectContract(contract: ContractKind, trump: Suit | null): void;
  requestRedeal(): void;
  declineRedeal(): void;
  nextHand(): void;
  /** Masadan ana menüye; oyun kayıtlı kalır. */
  leaveTable(): void;
  /** Oyunu bırak: kaydı siler. */
  abandonGame(): void;
  updateSettings(patch: Partial<Settings>): void;
}

export interface StoreDeps {
  readonly slot: SaveSlot;
  readonly now?: () => number;
  readonly random?: () => number;
  readonly seed?: () => number;
  readonly settings?: Settings;
  readonly opponents?: (levels: OpponentLevels) => readonly [SeatInfo, SeatInfo, SeatInfo];
  /** Varsayılan: `botDecision` (eşzamanlı). Tarayıcıda Web Worker kullanılır (`botRunner.ts`). */
  readonly decide?: BotDecider;
  readonly humanName?: string;
}

export type GameStore = StoreApi<GameStoreState>;

/** Bu dağıtımda insanın yeniden dağıtım kararı için anahtar. */
export function redealKey(session: GameSession): string {
  return `${session.state.handIndex}:${session.state.hands[HUMAN_SEAT].join(",")}`;
}

/** İnsan yeniden dağıtım isteyebilir ve henüz karar vermedi mi. */
export function redealOffered(session: GameSession, declined: string | null): boolean {
  return viewFor(session.state, HUMAN_SEAT).canRequestRedeal && declined !== redealKey(session);
}

function randomSeed(): number {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0]!;
}

function defaultOpponents(levels: OpponentLevels): readonly [SeatInfo, SeatInfo, SeatInfo] {
  // 1. koltuk sağda, 2. üstte, 3. solda (ccw yönünde sıradaki oyuncu sağdaki).
  const [right, top, left] = strings.players.opponents;
  return [
    { name: right, kind: "bot", difficulty: levels[0] },
    { name: top, kind: "bot", difficulty: levels[1] },
    { name: left, kind: "bot", difficulty: levels[2] },
  ];
}

export function createGameStore(deps: StoreDeps): GameStore {
  const now = deps.now ?? Date.now;
  const random = deps.random ?? Math.random;
  const decide = deps.decide ?? botDecision;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** Bekleyen eşzamansız kararın anahtarı; durum değişince eski sonuç yok sayılır. */
  let pending = 0;
  let flashId = 0;

  const store = createStore<GameStoreState>()((set, get) => {
    const clearTimer = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      pending++;
    };

    const persist = (session: GameSession) => {
      if (session.state.phase === "gameOver") {
        deps.slot.clear();
        set({ saved: null });
      } else {
        deps.slot.save(session);
        set({ saved: session });
      }
    };

    /** Yeni durumu yerleştirir, animasyon bilgisini çıkarır, kaydeder ve sıradakini planlar. */
    const commit = (prev: GameSession, result: StepResult) => {
      const won = result.events.find((e): e is Extract<GameEvent, { type: "trickWon" }> => e.type === "trickWon");
      let flash = get().flash;
      if (won) {
        const before = viewFor(prev.state, HUMAN_SEAT).handScores;
        const after = viewFor(result.session.state, HUMAN_SEAT).handScores;
        const deltas = after.map((v, i) => v - before[i]!) as unknown as PerSeat<number>;
        if (deltas.some((d) => d !== 0)) flash = { id: ++flashId, deltas };
      }
      set({
        session: result.session,
        heldTrick: won ? { plays: won.plays, winner: won.seat, trickIndex: won.trickIndex } : null,
        flash,
      });
      persist(result.session);
      schedule();
    };

    /** Bekleyen işi (el toplama, bot hamlesi) zamanlar. İnsan beklenirken hiçbir şey yapmaz. */
    const schedule = () => {
      clearTimer();
      const { session, heldTrick, screen, settings, redealDeclined } = get();
      if (session === null || screen !== "table") return;
      const timing = timingFor(settings.speed);
      if (heldTrick !== null) {
        timer = setTimeout(() => {
          timer = null;
          set({ heldTrick: null });
          schedule();
        }, timing.trickHold);
        return;
      }
      if (redealOffered(session, redealDeclined)) return;
      const delay = timing.botMin + random() * (timing.botMax - timing.botMin);
      const play = (decision: BotDecision | null, wait: number) => {
        if (decision === null) return;
        timer = setTimeout(() => {
          timer = null;
          const current = get().session;
          if (current !== session) return;
          commit(current, applyBotDecision(current, decision, now()));
        }, wait);
      };
      const result = decide(session);
      if (!(result instanceof Promise)) {
        play(result, delay);
        return;
      }
      // Hesap süresi görsel gecikmeden düşülür: hızlı kararlar yine 400–900 ms'de gelir.
      const key = ++pending;
      const started = now();
      const settle = (decision: BotDecision | null) => {
        if (key !== pending || get().session !== session) return;
        play(decision, Math.max(0, delay - (now() - started)));
      };
      result.then(settle, () => settle(botDecision(session)));
    };

    const human = (action: Action) => {
      const { session, heldTrick } = get();
      if (session === null || heldTrick !== null) return;
      commit(session, applyAction(session, action, now()));
    };

    return {
      screen: "menu",
      loaded: false,
      saved: null,
      session: null,
      heldTrick: null,
      flash: null,
      redealDeclined: null,
      settings: deps.settings ?? loadSettings(),

      init() {
        const value = deps.slot.load();
        const saved = isGameSession(value) && value.state.phase !== "gameOver" ? value : null;
        set({ saved, loaded: true });
      },

      goTo(screen) {
        set({ screen });
        schedule();
      },

      startGame({ selectionMode, levels }) {
        const session = newSession({
          rules: { ...CLASSIC_RULES, selectionMode },
          seed: (deps.seed ?? randomSeed)(),
          opponents: (deps.opponents ?? defaultOpponents)(levels),
          humanName: deps.humanName ?? "Sen",
          now: now(),
        });
        set({ session, screen: "table", heldTrick: null, flash: null, redealDeclined: null });
        persist(session);
        schedule();
      },

      continueGame() {
        const saved = get().saved;
        if (saved === null) return;
        set({ session: saved, screen: "table", heldTrick: null, flash: null, redealDeclined: null });
        schedule();
      },

      playCard(card) {
        human({ type: "playCard", seat: HUMAN_SEAT, card });
      },

      selectContract(contract, trump) {
        human({ type: "selectContract", seat: HUMAN_SEAT, contract, trump });
      },

      requestRedeal() {
        human({ type: "requestRedeal", seat: HUMAN_SEAT });
      },

      declineRedeal() {
        const session = get().session;
        if (session === null) return;
        set({ redealDeclined: redealKey(session) });
        schedule();
      },

      nextHand() {
        const session = get().session;
        if (session === null || session.state.phase !== "handComplete") return;
        set({ heldTrick: null });
        human({ type: "nextHand" });
      },

      leaveTable() {
        clearTimer();
        set({ screen: "menu", session: null, heldTrick: null });
      },

      abandonGame() {
        clearTimer();
        deps.slot.clear();
        set({ screen: "menu", session: null, saved: null, heldTrick: null });
      },

      updateSettings(patch) {
        const settings = { ...get().settings, ...patch };
        saveSettings(settings);
        set({ settings });
        schedule();
      },

    };
  });
  return store;
}
