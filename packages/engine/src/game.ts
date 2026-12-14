/**
 * Durum makinesi: deal → select → play → (handComplete) → … → gameOver.
 * `apply` saftır: durumu değiştirmez, yeni durum ve olaylar döner.
 */
import { ALL_CARD_IDS, SUITS, sortCards, suitOf, type CardId, type Suit } from "./cards.js";
import { PENALTY_CARD_COUNT, handTotal, isPenaltyCard, scoreHand } from "./contracts.js";
import { legalPlays, trickWinner } from "./play.js";
import { isWeakTrumpHand, penaltyCardsByWinner, type PlayerView } from "./playerView.js";
import { nextRandom, shuffle } from "./rng.js";
import { isPenalty, totalHands, validateRules, type ContractKind, type TableRules } from "./rules.js";
import { contractOptions } from "./selection.js";
import type { GameState } from "./state.js";
import { SEATS, nextSeat, type Action, type CompletedTrick, type GameEvent, type HandRecord, type PerSeat, type Seat } from "./types.js";

export type EngineErrorCode =
  | "INVALID_RULES"
  | "MISSING_FIRST_SELECTOR"
  | "BAD_ACTION"
  | "WRONG_PHASE"
  | "NOT_YOUR_TURN"
  | "ILLEGAL_CONTRACT"
  | "ILLEGAL_CARD"
  | "REDEAL_NOT_ALLOWED";

/** Geçersiz eylem. Arayüz `code` alanına göre Türkçe metin gösterir. */
export class EngineError extends Error {
  constructor(
    readonly code: EngineErrorCode,
    detail?: string,
  ) {
    super(detail === undefined ? code : `${code}: ${detail}`);
    this.name = "EngineError";
  }
}

export interface ApplyResult {
  readonly state: GameState;
  readonly events: readonly GameEvent[];
}

export interface CreateGameOptions {
  /** Tohum: aynı tohum ve aynı eylemler aynı oyunu verir. */
  readonly seed: number;
  /** `firstSelector: "manual"` ise ilk seçen koltuk. */
  readonly firstSelector?: Seat;
}

const EMPTY_HANDS: PerSeat<readonly CardId[]> = [[], [], [], []];

function deal(rng: number): [PerSeat<readonly CardId[]>, number] {
  const [deck, next] = shuffle(ALL_CARD_IDS, rng);
  const hands = SEATS.map((s) => sortCards(deck.slice(s * 13, s * 13 + 13)));
  return [hands as unknown as PerSeat<readonly CardId[]>, next];
}

/** Yeni el: kartları dağıtır, seçim evresine geçer (naturel cezada seçim kendiliğinden). */
function startHand(state: GameState, events: GameEvent[]): GameState {
  const [hands, rng] = deal(state.rng);
  const s: GameState = {
    ...state,
    rng,
    hands,
    phase: "select",
    contract: null,
    trump: null,
    turn: state.selector,
    currentTrick: { leader: state.selector, plays: [] },
    tricks: [],
    trumpBroken: false,
    heartsBroken: false,
  };
  events.push({ type: "handDealt", handIndex: s.handIndex, selector: s.selector });
  if (s.rules.selectionMode === "naturel") {
    const fixed = s.rules.naturelOrder[s.handIndex];
    if (fixed !== undefined && fixed !== "koz") return beginPlay(s, fixed, null, events);
  }
  return s;
}

function beginPlay(state: GameState, contract: ContractKind, trump: Suit | null, events: GameEvent[]): GameState {
  events.push({ type: "contractSelected", seat: state.selector, contract, trump });
  return {
    ...state,
    phase: "play",
    contract,
    trump,
    turn: state.selector,
    currentTrick: { leader: state.selector, plays: [] },
  };
}

/** Yeni parti. Kurallar geçersizse `EngineError("INVALID_RULES")`. */
export function createGame(rules: TableRules, options: CreateGameOptions): ApplyResult {
  const problems = validateRules(rules);
  if (problems.length > 0) throw new EngineError("INVALID_RULES", problems.join(", "));
  let rng = options.seed >>> 0;
  let selector: Seat;
  switch (rules.firstSelector) {
    case "twoOfDiamonds": {
      // İlk dağıtım startHand'de aynı rng durumuyla yapılır: aynı eller.
      const [hands] = deal(rng);
      selector = SEATS.find((s) => hands[s].includes("D2"))!;
      break;
    }
    case "random": {
      const [r, n] = nextRandom(rng);
      rng = n;
      selector = Math.floor(r * 4) as Seat;
      break;
    }
    case "manual":
      if (options.firstSelector === undefined) throw new EngineError("MISSING_FIRST_SELECTOR");
      selector = options.firstSelector;
      break;
  }
  const base: GameState = {
    rules,
    rng,
    phase: "select",
    handIndex: 0,
    totalHands: totalHands(rules),
    selector,
    hands: EMPTY_HANDS,
    contract: null,
    trump: null,
    turn: null,
    currentTrick: { leader: selector, plays: [] },
    tricks: [],
    trumpBroken: false,
    heartsBroken: false,
    history: [],
    totals: [0, 0, 0, 0],
    kingBy: null,
  };
  const events: GameEvent[] = [];
  return { state: startHand(base, events), events };
}

/** Oyuncunun şu an seçebileceği kontratlar; sırası değilse boş. */
export function legalContracts(state: GameState, seat: Seat): ContractKind[] {
  if (state.phase !== "select" || state.selector !== seat) return [];
  return contractOptions(state.rules, state.history, state.handIndex, seat);
}

/** Oyuncunun şu an atabileceği kartlar; sırası değilse boş. */
export function legalCards(state: GameState, seat: Seat): CardId[] {
  if (state.phase !== "play" || state.turn !== seat || state.contract === null) return [];
  return legalPlays(state.hands[seat], {
    contract: state.contract,
    trump: state.trump,
    rules: state.rules,
    trick: state.currentTrick.plays,
    trumpBroken: state.trumpBroken,
    heartsBroken: state.heartsBroken,
  });
}

/** Koz elinde, ilk kart atılmadan önce, zayıf eli olan oyuncu yeniden dağıtım isteyebilir. */
export function canRequestRedeal(state: GameState, seat: Seat): boolean {
  return (
    state.rules.misdealIfWeakTrumpHand &&
    state.phase === "play" &&
    state.contract === "koz" &&
    state.tricks.length === 0 &&
    state.currentTrick.plays.length === 0 &&
    isWeakTrumpHand(state.hands[seat])
  );
}

function setSeat<T>(arr: PerSeat<T>, seat: Seat, value: T): PerSeat<T> {
  const out = [...arr];
  out[seat] = value;
  return out as unknown as PerSeat<T>;
}

/** Bütün cezalı kartlar alındı mı (erken bitiş için). */
function penaltiesGone(contract: ContractKind, tricks: readonly CompletedTrick[]): boolean {
  if (!isPenalty(contract)) return false;
  const total = PENALTY_CARD_COUNT[contract];
  if (total === undefined) return false;
  let taken = 0;
  for (const t of tricks) for (const p of t.plays) if (isPenaltyCard(contract, p.card)) taken++;
  return taken >= total;
}

function winnersOf(totals: PerSeat<number>): Seat[] {
  const best = Math.max(...totals);
  return SEATS.filter((s) => totals[s] === best);
}

function finishHand(state: GameState, early: boolean, events: GameEvent[]): GameState {
  const contract = state.contract!;
  const scores = scoreHand(contract, state.tricks, state.rules);
  const totals = SEATS.map((s) => state.totals[s] + scores[s]) as unknown as PerSeat<number>;
  const record: HandRecord = {
    handIndex: state.handIndex,
    selector: state.selector,
    contract,
    trump: state.trump,
    scores,
    tricksPlayed: state.tricks.length,
  };
  events.push({ type: "handScored", handIndex: state.handIndex, contract, scores, totals, early });
  const last = state.kingBy !== null || state.handIndex + 1 >= state.totalHands;
  const next: GameState = { ...state, totals, history: [...state.history, record], turn: null, phase: last ? "gameOver" : "handComplete" };
  if (last) {
    const winners = state.kingBy !== null ? [state.kingBy] : winnersOf(totals);
    events.push({ type: "gameOver", totals, winners, kingBy: state.kingBy });
  }
  return next;
}

function playCard(state: GameState, seat: Seat, card: CardId, events: GameEvent[]): GameState {
  if (state.phase !== "play") throw new EngineError("WRONG_PHASE");
  if (state.turn !== seat) throw new EngineError("NOT_YOUR_TURN");
  if (!legalCards(state, seat).includes(card)) throw new EngineError("ILLEGAL_CARD", card);
  events.push({ type: "cardPlayed", seat, card });
  const suit = suitOf(card);
  const plays = [...state.currentTrick.plays, { seat, card }];
  let s: GameState = {
    ...state,
    hands: setSeat(state.hands, seat, state.hands[seat].filter((c) => c !== card)),
    trumpBroken: state.trumpBroken || suit === state.trump,
    heartsBroken: state.heartsBroken || suit === "H",
    currentTrick: { leader: state.currentTrick.leader, plays },
  };
  if (plays.length < 4) return { ...s, turn: nextSeat(seat, state.rules.direction) };

  const winner = trickWinner(plays, state.trump);
  const trick: CompletedTrick = { leader: state.currentTrick.leader, plays, winner };
  const tricks = [...state.tricks, trick];
  events.push({ type: "trickWon", seat: winner, trickIndex: tricks.length - 1, plays });
  s = { ...s, tricks, currentTrick: { leader: winner, plays: [] }, turn: winner };

  const king = state.rules.kingEndsGame;
  if (state.contract === "koz" && king !== "off" && s.kingBy === null) {
    if (tricks.filter((t) => t.winner === winner).length >= king) s = { ...s, kingBy: winner };
  }
  if (tricks.length === 13) return finishHand(s, false, events);
  if (state.rules.endWhenPenaltiesGone && penaltiesGone(state.contract!, tricks)) return finishHand(s, true, events);
  return s;
}

function selectContract(state: GameState, action: Extract<Action, { type: "selectContract" }>, events: GameEvent[]): GameState {
  if (state.phase !== "select") throw new EngineError("WRONG_PHASE");
  if (state.selector !== action.seat) throw new EngineError("NOT_YOUR_TURN");
  if (!legalContracts(state, action.seat).includes(action.contract)) throw new EngineError("ILLEGAL_CONTRACT", action.contract);
  const trump = action.trump ?? null;
  if (action.contract === "koz" ? !SUITS.includes(trump as Suit) : trump !== null) {
    throw new EngineError("ILLEGAL_CONTRACT", "trump");
  }
  return beginPlay(state, action.contract, trump, events);
}

/** Eylemi uygular. Geçersizse `EngineError` fırlatır; durum değişmez. */
export function apply(state: GameState, action: Action): ApplyResult {
  const events: GameEvent[] = [];
  if ("seat" in action && !SEATS.includes(action.seat)) throw new EngineError("BAD_ACTION", "seat");
  let next: GameState;
  switch (action.type) {
    case "selectContract":
      next = selectContract(state, action, events);
      break;
    case "playCard":
      next = playCard(state, action.seat, action.card, events);
      break;
    case "requestRedeal":
      if (!canRequestRedeal(state, action.seat)) throw new EngineError("REDEAL_NOT_ALLOWED");
      events.push({ type: "redealRequested", seat: action.seat });
      // Aynı seçen yeniden seçer; kullanılan koz hakkı geri gelir (hak geçmişten hesaplanır).
      next = startHand(state, events);
      break;
    case "nextHand":
      if (state.phase !== "handComplete") throw new EngineError("WRONG_PHASE");
      next = startHand(
        { ...state, handIndex: state.handIndex + 1, selector: nextSeat(state.selector, state.rules.direction) },
        events,
      );
      break;
    default:
      throw new EngineError("BAD_ACTION");
  }
  return { state: next, events };
}

/** Oyuncunun gördüğü masa. Başka oyuncunun eli ve rastgelelik durumu içermez. */
export function viewFor(state: GameState, seat: Seat): PlayerView {
  const contract = state.contract;
  return {
    seat,
    rules: state.rules,
    phase: state.phase,
    handIndex: state.handIndex,
    totalHands: state.totalHands,
    selector: state.selector,
    contract,
    trump: state.trump,
    turn: state.turn,
    hand: [...state.hands[seat]],
    handCounts: state.hands.map((h) => h.length) as unknown as PerSeat<number>,
    currentTrick: state.currentTrick,
    trickHistory: state.tricks,
    trumpBroken: state.trumpBroken,
    heartsBroken: state.heartsBroken,
    tricksTaken: SEATS.map((s) => state.tricks.filter((t) => t.winner === s).length) as unknown as PerSeat<number>,
    penaltyCardsTaken: penaltyCardsByWinner(contract, state.tricks),
    handScores: contract === null ? [0, 0, 0, 0] : scoreHand(contract, state.tricks, state.rules),
    totals: state.totals,
    history: state.history,
    kingBy: state.kingBy,
    canRequestRedeal: canRequestRedeal(state, seat),
  };
}

/** Oynanan ellerin dağıttığı toplam puan; sıfır toplam kontrolü için. Varsayılan puanlarla tam parti = 0. */
export function expectedTotal(rules: TableRules, history: readonly HandRecord[]): number {
  return history.reduce((sum, h) => sum + handTotal(h.contract, rules), 0);
}
