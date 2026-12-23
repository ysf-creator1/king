/** Türk daması motoru (docs/kurallar/dama.md): 2 kişi, zorunlu ve en çok alış, uçan dama. */
import { IllegalMove, clone, emit, randomInt, type GameEvent, type GameModule, type Phase, type RoundNote, type RoundResult } from "../core.js";
import { decideDama } from "./ai.js";
import { DAMA_FIELDS, DAMA_QUIET_LIMIT, applyDama, damaCount, isDama, damaSteps, parseDamaMove, samePath, damaSideOf, startDama, type DamaMove, type DamaRules, type DamaStep, type DamaView, type DamaSide } from "./view.js";

export interface DamaState {
  readonly rules: DamaRules;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  turn: number;
  white: number;
  board: number[];
  last: (DamaStep & { seat: number }) | null;
  quiet: number;
  /** Son geri dönülmez hamleden beri gelen konumlar (tekrar sayımı). */
  seen: string[];
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

const keyOf = (state: DamaState) => `${state.turn}${state.board.map((p) => "ADBCE"[p + 2]).join("")}`;

function setUp(state: DamaState): void {
  state.board = startDama();
  state.turn = state.white;
  state.last = null;
  state.quiet = 0;
  state.seen = [keyOf(state)];
  state.result = null;
  state.phase = "play";
  emit(state, "deal", state.white);
}

/** Oyun biter: `winner` null ise berabere (yarımşar puan). */
function finish(state: DamaState, winner: number | null, note: RoundNote): void {
  const deltas = [0, 1].map((seat) => (winner === null ? 0.5 : seat === winner ? 1 : 0));
  deltas.forEach((d, seat) => (state.scores[seat]! += d));
  state.result = { deltas, winner, notes: [note] };
  const [a, b] = state.scores as [number, number];
  const left = state.rules.games - state.round - 1;
  // Kalan oyunlar sonucu değiştiremeyecekse maç erken biter.
  state.phase = left === 0 || Math.abs(a - b) > left ? "over" : "roundOver";
  if (state.phase === "over") state.winners = a === b ? [] : [a > b ? 0 : 1];
  emit(state, "finish", winner ?? -1);
}

function apply(input: DamaState, seat: number, move: DamaMove): DamaState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  const state = clone(input);
  const other = 1 - seat;
  if (move.type === "resign") {
    finish(state, other, { code: "resigned", seat });
    return state;
  }
  const side = damaSideOf(state, seat);
  const step = damaSteps(state.board, side).find((s) => samePath(s.path, move.path));
  if (!step) throw new IllegalMove("move");
  const [from, to] = [step.path[0]!, step.path.at(-1)!];
  const man = !isDama(state.board[from]!);
  state.board = applyDama(state.board, step);
  state.last = { ...step, seat };
  state.turn = other;
  const progress = man || step.taken.length > 0;
  state.quiet = progress ? 0 : state.quiet + 1;
  if (man && isDama(state.board[to]!)) emit(state, "crown", seat);
  else emit(state, step.taken.length > 1 ? "takeMany" : step.taken.length === 1 ? "take" : "move", seat, step.taken.length > 0 ? step.taken.length : undefined);
  state.seen = progress ? [keyOf(state)] : [...state.seen, keyOf(state)];

  const theirs = damaCount(state.board, (side * -1) as DamaSide);
  const mine = damaCount(state.board, side);
  if (theirs.men + theirs.kings === 0) finish(state, seat, { code: "captured", seat });
  else if (damaSteps(state.board, (side * -1) as DamaSide).length === 0) finish(state, seat, { code: "blocked", seat });
  else if (mine.men + mine.kings === 1 && theirs.men + theirs.kings === 1 && (mine.kings === 1) === (theirs.kings === 1)) {
    // Teke tek (dama damaya): sıradaki hemen alamıyorsa kimse yenemez.
    if (mine.kings === 1 && damaSteps(state.board, (side * -1) as DamaSide)[0]!.taken.length === 0) finish(state, null, { code: "drawAlone" });
  } else if (state.quiet >= DAMA_QUIET_LIMIT) finish(state, null, { code: "drawQuiet", n: DAMA_QUIET_LIMIT / 2 });
  else if (repeats(state) >= 3) finish(state, null, { code: "drawRepeat" });
  return state;
}

const repeats = (state: DamaState): number => {
  const now = state.seen.at(-1);
  return state.seen.filter((k) => k === now).length;
};

function viewFor(state: DamaState, seat: number): DamaView {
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
    board: state.board,
    white: state.white,
    last: state.last,
    quiet: state.quiet,
    repeats: repeats(state),
  };
}

export const damaGame: GameModule<DamaState, DamaView, DamaMove, DamaRules> = {
  id: "dama",
  seats: [2],
  fields: DAMA_FIELDS,
  create(rules, _players, seed) {
    const state: DamaState = { rules, rng: seed >>> 0, phase: "play", round: 0, scores: [0, 0], turn: 0, white: 0, board: [], last: null, quiet: 0, seen: [], result: null, winners: null, events: [], eventId: 0 };
    state.white = randomInt(state, 2);
    setUp(state);
    return state;
  },
  acting: (state) => (state.phase === "play" ? [state.turn] : []),
  apply,
  next(input) {
    if (input.phase !== "roundOver") throw new IllegalMove("phase");
    const state = clone(input);
    state.round++;
    state.white = 1 - state.white;
    setUp(state);
    return state;
  },
  phase: (state) => state.phase,
  // Alınan taşlar görülsün: sıra hemen geçmesin.
  holds: (before, after) => (after.last?.taken.length ?? 0) > 1 && before.last !== after.last,
  viewFor,
  parseMove: parseDamaMove,
  decide: decideDama,
};
