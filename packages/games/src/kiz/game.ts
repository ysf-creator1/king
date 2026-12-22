/** Kız tavlası motoru: 2 kişi; zar at, pulları kendin oyna (docs/kurallar/kiz-tavlasi.md). */
import { IllegalMove, clone, emit, randomInt, type GameEvent, type GameModule, type Phase, type RoundResult } from "../core.js";
import { decideKiz } from "./ai.js";
import { KIZ_CHECKERS, KIZ_FIELDS, applyDie, canUse, diceToPlay, parseKizMove, startHome, type KizHome, type KizMove, type KizRules, type KizView } from "./view.js";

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
  /** Sıradakinin oynanmamış zarları; boşsa zar atacak. */
  left: number[];
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

function setUp(state: KizState): void {
  state.homes = [startHome(), startHome()];
  state.turn = state.starter;
  state.lastRoll = null;
  state.left = [];
  state.result = null;
  state.phase = "play";
}

function create(rules: KizRules, _players: number, seed: number): KizState {
  const state: KizState = { rules, rng: seed >>> 0, phase: "play", round: 0, scores: [0, 0], turn: 0, starter: 0, homes: [], lastRoll: null, left: [], result: null, winners: null, events: [], eventId: 0 };
  state.starter = randomInt(state, 2);
  setUp(state);
  return state;
}

/** Şimdi oynanabilen zarlar (aynı sayı bir kez). */
function playable(state: KizState): number[] {
  const home = state.homes[state.turn]!;
  return [...new Set(state.left)].filter((die) => canUse(home, die));
}

/** Oynanacak zar kalmadıysa sıra geçer. */
function endIfDone(state: KizState): void {
  if (playable(state).length > 0) return;
  state.left = [];
  state.turn = 1 - state.turn;
}

function apply(input: KizState, seat: number, move: KizMove): KizState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  const state = clone(input);
  state.left ??= [];
  if (move.type === "roll") {
    if (state.left.length > 0) throw new IllegalMove("move");
    const dice = [randomInt(state, 6) + 1, randomInt(state, 6) + 1];
    state.lastRoll = { seat, dice };
    state.left = diceToPlay(dice);
    emit(state, "roll", seat, dice.join("-"));
    endIfDone(state);
    return state;
  }
  if (!playable(state).includes(move.die)) throw new IllegalMove("move");
  const dice = state.lastRoll!.dice;
  const double = dice.length === 2 && dice[0] === dice[1];
  state.homes[seat] = applyDie(state.homes[seat]!, move.die, double);
  state.left.splice(state.left.indexOf(move.die), 1);
  emit(state, "play", seat, String(move.die));
  if (state.homes[seat]!.off === KIZ_CHECKERS) {
    state.left = [];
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
  endIfDone(state);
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
    left: state.phase === "play" ? (state.left ?? []) : [],
    playable: state.phase === "play" ? playable({ ...state, left: state.left ?? [] }) : [],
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
