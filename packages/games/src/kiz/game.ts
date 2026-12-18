/** Kız tavlası motoru: 2 kişi, yalnız zar (docs/kurallar/kiz-tavlasi.md). */
import { IllegalMove, clone, emit, randomInt, type GameEvent, type GameModule, type Phase, type RoundResult } from "../core.js";
import { decideKiz } from "./ai.js";
import { KIZ_CHECKERS, KIZ_FIELDS, applyRoll, parseKizMove, startHome, type KizHome, type KizMove, type KizRules, type KizView } from "./view.js";

export interface KizState {
  readonly rules: KizRules;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  turn: number;
  /** Oyunu başlatan: her oyunda değişir. */
  starter: number;
  homes: KizHome[];
  lastRoll: { seat: number; dice: number[] } | null;
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

function setUp(state: KizState): void {
  state.homes = [startHome(), startHome()];
  state.turn = state.starter;
  state.lastRoll = null;
  state.result = null;
  state.phase = "play";
}

function create(rules: KizRules, _players: number, seed: number): KizState {
  const state: KizState = { rules, rng: seed >>> 0, phase: "play", round: 0, scores: [0, 0], turn: 0, starter: 0, homes: [], lastRoll: null, result: null, winners: null, events: [], eventId: 0 };
  state.starter = randomInt(state, 2);
  setUp(state);
  return state;
}

function apply(input: KizState, seat: number, move: KizMove): KizState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  if (move.type !== "roll") throw new IllegalMove("move");
  const state = clone(input);
  const dice = [randomInt(state, 6) + 1, randomInt(state, 6) + 1];
  state.homes[seat] = applyRoll(state.homes[seat]!, dice);
  state.lastRoll = { seat, dice };
  emit(state, "roll", seat, dice.join("-"));
  if (state.homes[seat]!.off === KIZ_CHECKERS) {
    const points = state.rules.mars && state.homes[1 - seat]!.off === 0 ? 2 : 1;
    state.scores[seat]! += points;
    const deltas = [0, 0];
    deltas[seat] = points;
    state.result = { deltas, winner: seat, notes: [{ code: points === 2 ? "mars" : "won", seat, n: points }] };
    state.phase = state.scores[seat]! >= state.rules.matchTo ? "over" : "roundOver";
    if (state.phase === "over") state.winners = [seat];
    emit(state, "finish", seat);
    return state;
  }
  state.turn = 1 - seat;
  return state;
}

function viewFor(state: KizState, seat: number): KizView {
  return {
    me: seat,
    players: 2,
    phase: state.phase,
    turn: state.phase === "play" ? state.turn : null,
    round: state.round,
    scores: state.scores,
    rules: state.rules,
    events: state.events,
    result: state.result,
    winners: state.winners,
    homes: state.homes,
    lastRoll: state.lastRoll,
  };
}

export const kizGame: GameModule<KizState, KizView, KizMove, KizRules> = {
  id: "kizTavlasi",
  seats: [2],
  fields: KIZ_FIELDS,
  create,
  acting: (state) => (state.phase === "play" ? [state.turn] : []),
  apply,
  next(input) {
    if (input.phase !== "roundOver") throw new IllegalMove("phase");
    const state = clone(input);
    state.round++;
    state.starter = 1 - state.starter;
    setUp(state);
    return state;
  },
  phase: (state) => state.phase,
  viewFor,
  parseMove: parseKizMove,
  decide: decideKiz,
};
