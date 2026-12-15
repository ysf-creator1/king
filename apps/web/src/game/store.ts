/**
 * Uygulama durumu (Zustand): ekran, etkin oturum, zamanlama ve kayıt.
 * Oyun kuralları motorda, kararlar `session.ts` içinde; burada yalnız "ne zaman" var.
 */
import type { Advice, Difficulty } from "@king/ai";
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
import {
  adviceKey,
  adviceSeed,
  computeAdvice,
  loadCoachLog,
  rateMove,
  saveCoachLog,
  type CoachFn,
  type CoachMove,
} from "./coach";
import { loadTraining, saveTraining, trainingActive, type TrainingSettings } from "./training";

export type Screen = "menu" | "newGame" | "table" | "training" | "calc";

/** İnsanın şu anki kararı için koç önerisi. */
export interface CurrentAdvice {
  readonly key: string;
  readonly advice: Advice;
}

/** Hamle değerlendirmesi (destek 6): son hamlenin derecesi, kısa süre görünür. */
export interface MoveFeedback {
  readonly id: number;
  readonly move: CoachMove;
}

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
  /** Eğitici mod ayarları (bütün oyunlar için). */
  readonly training: TrainingSettings;
  /** Eğitici mod ekranından dönülecek ekran. */
  readonly returnTo: Screen;
  /** İnsanın şu anki kararı için öneri (hazırsa). */
  readonly advice: CurrentAdvice | null;
  /** Bu eldeki insan hamleleri ve değerlendirmeleri (el analizi). */
  readonly coachLog: readonly CoachMove[];
  readonly moveFeedback: MoveFeedback | null;
  /** Geri al (destek 7): insanın son kartından önceki oturum. */
  readonly undo: GameSession | null;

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
  updateTraining(next: TrainingSettings): void;
  /** Eğitici mod ekranını açar; kapanınca bulunduğu ekrana döner. */
  openTraining(): void;
  closeTraining(): void;
  /** İnsanın son kartını (ve ardından oynanan bot kartlarını) geri alır. */
  undoMove(): void;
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
  /** Varsayılan: `computeAdvice` (eşzamanlı). Tarayıcıda ayrı bir Web Worker (`coach.ts`). */
  readonly coach?: CoachFn;
  readonly training?: TrainingSettings;
  /** Eğitici ayarların ve hamle kaydının yazıldığı yer (varsayılan localStorage). */
  readonly storage?: Storage;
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
  const coach = deps.coach ?? computeAdvice;
  const storage = deps.storage ?? globalThis.localStorage;
  /** Bu oyunun hesaplanmış önerileri (anahtar → öneri). */
  const adviceCache = new Map<string, Advice>();
  /** Hesaplanmakta olan öneriler. */
  const advicePending = new Set<string>();
  let feedbackId = 0;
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
      refreshCoach();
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

    const saveLog = (moves: readonly CoachMove[]) => {
      const session = get().session;
      set({ coachLog: moves });
      if (session !== null) saveCoachLog({ sessionId: session.id, moves }, storage);
    };

    /** Öneri geldi: önbelleğe al, bekleyen hamleyi derecelendir, şu anki karara aitse göster. */
    const adviceReady = (sessionId: string, key: string, advice: Advice | null) => {
      advicePending.delete(key);
      const session = get().session;
      if (advice === null || session === null || session.id !== sessionId) return;
      adviceCache.set(key, advice);
      const log = get().coachLog;
      const index = log.findIndex((m) => m.key === key && m.rating === null);
      if (index >= 0) {
        const rated = rateMove(log[index]!, advice);
        saveLog(log.map((m, i) => (i === index ? rated : m)));
        if (index === log.length - 1) showFeedback(rated);
      }
      if (adviceKey(viewFor(session.state, HUMAN_SEAT)) === key) set({ advice: { key, advice } });
    };

    const requestAdvice = (session: GameSession, key: string) => {
      if (adviceCache.has(key) || advicePending.has(key)) return;
      const view = viewFor(session.state, HUMAN_SEAT);
      const request = { view, seed: adviceSeed(session.id, key) };
      advicePending.add(key);
      let result: ReturnType<CoachFn>;
      try {
        result = coach(request);
      } catch {
        advicePending.delete(key);
        return;
      }
      if (result instanceof Promise) {
        result.then(
          (advice) => adviceReady(session.id, key, advice),
          () => adviceReady(session.id, key, computeAdvice(request)),
        );
      } else {
        adviceReady(session.id, key, result);
      }
    };

    /** İnsanın sırasıysa öneriyi hazırlar (eğitici mod açıkken). */
    const refreshCoach = () => {
      const { session, training } = get();
      if (session === null || !trainingActive(training)) {
        if (get().advice !== null) set({ advice: null });
        return;
      }
      const view = viewFor(session.state, HUMAN_SEAT);
      const key = adviceKey(view);
      const current = get().advice;
      if (key === null) {
        if (current !== null) set({ advice: null });
        return;
      }
      // Kontrat önerisi yalnız öneri desteği açıkken (el analizi kart hamlelerini değerlendirir).
      if (view.phase === "select" && !training.supports.suggestion) return;
      const cached = adviceCache.get(key);
      if (cached !== undefined) {
        if (current?.key !== key) set({ advice: { key, advice: cached } });
        return;
      }
      if (current !== null) set({ advice: null });
      requestAdvice(session, key);
    };

    const showFeedback = (move: CoachMove) => {
      if (move.rating === null || !get().training.supports.moveRating) return;
      set({ moveFeedback: { id: ++feedbackId, move } });
    };

    /** Yeni oyun ya da kayıttan devam: koç belleği sıfırlanır. */
    const resetCoach = (moves: CoachMove[]) => {
      adviceCache.clear();
      advicePending.clear();
      set({ advice: null, coachLog: moves, moveFeedback: null, undo: null });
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
      training: deps.training ?? loadTraining(storage),
      returnTo: "menu",
      advice: null,
      coachLog: [],
      moveFeedback: null,
      undo: null,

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
        resetCoach([]);
        saveCoachLog({ sessionId: session.id, moves: [] }, storage);
        persist(session);
        schedule();
        refreshCoach();
      },

      continueGame() {
        const saved = get().saved;
        if (saved === null) return;
        set({ session: saved, screen: "table", heldTrick: null, flash: null, redealDeclined: null });
        resetCoach(loadCoachLog(saved.id, storage).filter((m) => m.handIndex === saved.state.handIndex));
        schedule();
        refreshCoach();
      },

      playCard(card) {
        const { session: before, heldTrick, training } = get();
        if (before === null || heldTrick !== null) return;
        const view = viewFor(before.state, HUMAN_SEAT);
        const key = adviceKey(view);
        human({ type: "playCard", seat: HUMAN_SEAT, card });
        if (get().session === before) return;
        set({ undo: training.supports.undo && get().session!.state.phase === "play" ? before : null });
        if (key === null || !trainingActive(training)) return;
        const move = rateMove(
          {
            key,
            handIndex: view.handIndex,
            trickIndex: view.trickHistory.length,
            card,
            best: null,
            rating: null,
            loss: 0,
            cardReasons: [],
            bestReasons: [],
          },
          adviceCache.get(key),
        );
        saveLog([...get().coachLog.filter((m) => m.handIndex === view.handIndex && m.key !== key), move]);
        if (move.rating !== null) showFeedback(move);
        else requestAdvice(before, key);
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
        resetCoach([]);
        saveCoachLog({ sessionId: session.id, moves: [] }, storage);
        human({ type: "nextHand" });
      },

      leaveTable() {
        clearTimer();
        set({ screen: "menu", session: null, heldTrick: null });
      },

      abandonGame() {
        clearTimer();
        deps.slot.clear();
        saveCoachLog(null, storage);
        resetCoach([]);
        set({ screen: "menu", session: null, saved: null, heldTrick: null });
      },

      updateSettings(patch) {
        const settings = { ...get().settings, ...patch };
        saveSettings(settings);
        set({ settings });
        schedule();
      },

      updateTraining(next) {
        saveTraining(next, storage);
        set({ training: next, ...(next.supports.undo ? {} : { undo: null }) });
        refreshCoach();
      },

      openTraining() {
        const screen = get().screen;
        if (screen === "training") return;
        clearTimer();
        set({ returnTo: screen, screen: "training" });
      },

      closeTraining() {
        get().goTo(get().returnTo);
        refreshCoach();
      },

      undoMove() {
        const { undo, session } = get();
        if (undo === null || session === null) return;
        set({ undo: null });
        if (session.state.phase !== "play" || session.state.handIndex !== undo.state.handIndex) return;
        clearTimer();
        const log = get().coachLog;
        set({ session: undo, heldTrick: null, flash: null, moveFeedback: null });
        saveLog(log.slice(0, -1));
        persist(undo);
        schedule();
        refreshCoach();
      },

    };
  });
  return store;
}
