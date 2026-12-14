/**
 * Bilgisayara karşı oyun oturumu: motor durumu + koltuk bilgileri + yapay zekâ rastgeleliği.
 * React'tan bağımsız ve saf; zamanlama `store.ts` içinde. Düz JSON: olduğu gibi kaydedilir.
 */
import { policyFor, type Difficulty } from "@king/ai";
import {
  SEATS,
  apply,
  createGame,
  legalCards,
  legalContracts,
  nextRandom,
  validateRules,
  viewFor,
  type Action,
  type GameEvent,
  type GameState,
  type PerSeat,
  type Seat,
  type TableRules,
} from "@king/engine";

/** İnsan oyuncu her zaman 0. koltukta (ekranın altı). */
export const HUMAN_SEAT: Seat = 0;

export const SESSION_VERSION = 1;

export interface SeatInfo {
  readonly name: string;
  readonly kind: "human" | "bot";
  readonly difficulty: Difficulty | null;
}

export interface GameSession {
  readonly version: typeof SESSION_VERSION;
  readonly id: string;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly seats: PerSeat<SeatInfo>;
  readonly state: GameState;
  /** Yapay zekâ kararlarının rastgelelik durumu (dağıtımdan ayrı). */
  readonly aiRng: number;
}

export interface NewSessionOptions {
  readonly rules: TableRules;
  readonly seed: number;
  /** 1., 2., 3. koltuktaki rakiplerin adları ve seviyeleri. */
  readonly opponents: readonly [SeatInfo, SeatInfo, SeatInfo];
  readonly humanName: string;
  readonly now: number;
}

export function newSession(options: NewSessionOptions): GameSession {
  const { state } = createGame(options.rules, { seed: options.seed, firstSelector: HUMAN_SEAT });
  const human: SeatInfo = { name: options.humanName, kind: "human", difficulty: null };
  return {
    version: SESSION_VERSION,
    id: `${options.now.toString(36)}-${(options.seed >>> 0).toString(36)}`,
    createdAt: options.now,
    updatedAt: options.now,
    seats: [human, ...options.opponents],
    state,
    aiRng: (options.seed ^ 0x9e3779b9) >>> 0,
  };
}

export interface StepResult {
  readonly session: GameSession;
  readonly events: readonly GameEvent[];
}

/** Eylemi uygular. Geçersizse motorun `EngineError`'ı fırlar. */
export function applyAction(session: GameSession, action: Action, now: number): StepResult {
  const { state, events } = apply(session.state, action);
  return { session: { ...session, state, updatedAt: now }, events };
}

/** Koltuk sırasındaki oyuncu (seçim ya da kart), yoksa null. */
export function actingSeat(state: GameState): Seat | null {
  if (state.phase === "select") return state.selector;
  if (state.phase === "play") return state.turn;
  return null;
}

/** Koz elinde, ilk kart atılmadan önceki an: yeniden dağıtım istenebilir. */
export function beforeFirstCard(state: GameState): boolean {
  return state.phase === "play" && state.tricks.length === 0 && state.currentTrick.plays.length === 0;
}

export interface BotDecision {
  readonly action: Action;
  /** Kararla ilerlemiş yapay zekâ rastgelelik durumu. */
  readonly aiRng: number;
}

/**
 * Sırası gelen botun eylemi. İnsanın sırasıysa, el bittiyse ya da oyun bittiyse null.
 * İlk kart atılmadan önce zayıf eli olan botlar yeniden dağıtım isteyebilir (sırası beklenmez).
 * Saf: aynı oturum her zaman aynı kararı verir.
 */
export function botDecision(session: GameSession): BotDecision | null {
  const { state, seats } = session;
  let rngState = session.aiRng;
  const rng = () => {
    const [value, next] = nextRandom(rngState);
    rngState = next;
    return value;
  };

  if (beforeFirstCard(state) && state.contract === "koz") {
    for (const seat of SEATS) {
      if (seats[seat].kind !== "bot") continue;
      const view = viewFor(state, seat);
      if (view.canRequestRedeal && policyFor(seats[seat].difficulty ?? "easy").wantsRedeal(view, rng)) {
        return { action: { type: "requestRedeal", seat }, aiRng: rngState };
      }
    }
  }

  const seat = actingSeat(state);
  if (seat === null || seats[seat].kind !== "bot") return null;
  const policy = policyFor(seats[seat].difficulty ?? "easy");
  const view = viewFor(state, seat);
  if (state.phase === "select") {
    const choice = policy.chooseContract(view, legalContracts(state, seat), rng);
    return { action: { type: "selectContract", seat, contract: choice.contract, trump: choice.trump }, aiRng: rngState };
  }
  const card = policy.chooseCard(view, legalCards(state, seat), rng);
  return { action: { type: "playCard", seat, card }, aiRng: rngState };
}

/** Bot kararını uygular. */
export function applyBotDecision(session: GameSession, decision: BotDecision, now: number): StepResult {
  const result = applyAction({ ...session, aiRng: decision.aiRng }, decision.action, now);
  return result;
}

/** Kayıttan okunan değerin geçerli bir oturum olup olmadığı (eski ya da bozuk kayıtları eler). */
export function isGameSession(value: unknown): value is GameSession {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Partial<GameSession>;
  return (
    v.version === SESSION_VERSION &&
    typeof v.id === "string" &&
    typeof v.aiRng === "number" &&
    Array.isArray(v.seats) &&
    v.seats.length === 4 &&
    typeof v.state === "object" &&
    v.state !== null &&
    Array.isArray(v.state.hands) &&
    typeof v.state.rules === "object" &&
    validateRules(v.state.rules).length === 0
  );
}
