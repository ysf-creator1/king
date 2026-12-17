/** Tavla motoru: 2 kişi, kırma, kapı, toplama, mars; maç sayıya kadar (docs/kurallar/tavla.md). */
import { IllegalMove, clone, emit, randomInt, type GameEvent, type GameModule, type Phase, type RoundResult } from "../core.js";
import { decideTavla } from "./ai.js";
import { CHECKERS, OFF, TAVLA_FIELDS, allTurns, applyStep, gamePoints, parseTavlaMove, sideKey, startSide, type Side, type TavlaMove, type TavlaRules, type TavlaView } from "./view.js";

const PLAYERS = 2;

export interface TavlaState {
  readonly rules: TavlaRules;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  turn: number;
  step: "roll" | "move";
  dice: number[];
  opening: number[] | null;
  /** 0. oyuncunun pulları kendi gözünden; 1. oyuncununki onun gözünden. */
  sides: number[][];
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

const die = (state: TavlaState) => randomInt(state, 6) + 1;
const sideOf = (state: TavlaState, seat: number): Side => ({ me: state.sides[seat]!, op: state.sides[1 - seat]! });

/** Oyunun başı: ikisi birer zar atar, büyük atan iki zarla başlar. */
function setUp(state: TavlaState): void {
  state.sides = [startSide(), startSide()];
  let a = die(state);
  let b = die(state);
  while (a === b) {
    a = die(state);
    b = die(state);
  }
  state.opening = [a, b];
  state.turn = a > b ? 0 : 1;
  state.dice = [a, b];
  state.step = "move";
  state.result = null;
  state.phase = "play";
  emit(state, "opening", state.turn, `${a}-${b}`);
  skipIfStuck(state);
}

/** Oynanacak yer yoksa sıra geçer. */
function skipIfStuck(state: TavlaState): void {
  if (allTurns(sideOf(state, state.turn), state.dice).length > 0) return;
  emit(state, "noMove", state.turn, state.dice.join("-"));
  state.turn = 1 - state.turn;
  state.step = "roll";
  state.dice = [];
}

function create(rules: TavlaRules, _players: number, seed: number): TavlaState {
  const state: TavlaState = { rules, rng: seed >>> 0, phase: "play", round: 0, scores: [0, 0], turn: 0, step: "roll", dice: [], opening: null, sides: [], result: null, winners: null, events: [], eventId: 0 };
  setUp(state);
  return state;
}

function apply(input: TavlaState, seat: number, move: TavlaMove): TavlaState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  const state = clone(input);
  if (move.type === "roll") {
    if (state.step !== "roll") throw new IllegalMove("step");
    state.dice = [die(state), die(state)];
    state.step = "move";
    state.opening = null;
    emit(state, "roll", seat, state.dice.join("-"));
    skipIfStuck(state);
    return state;
  }
  if (state.step !== "move") throw new IllegalMove("step");
  // Adımlar sırayla geçerli olmalı ve sonuç izinli bir sıranınkiyle aynı olmalı (zarın çoğu, büyük zar).
  let side: Side | null = sideOf(state, seat);
  const hitsBefore = side.op[25]!;
  for (const step of move.steps) {
    side = side && applyStep(side, step);
    if (side === null) throw new IllegalMove("step");
  }
  const allowed = allTurns(sideOf(state, seat), state.dice);
  const used = [...move.steps.map((s) => s.die)].sort().join();
  if (!allowed.some((t) => sideKey(t.result) === sideKey(side!) && [...t.steps.map((s) => s.die)].sort().join() === used)) throw new IllegalMove("turn");
  state.sides[seat] = [...side!.me];
  state.sides[1 - seat] = [...side!.op];
  emit(state, side!.op[25]! > hitsBefore ? "hit" : "move", seat, move.steps.map((s) => `${s.from}/${s.die}`).join(" "));
  if (side!.me[OFF] === CHECKERS) {
    const points = gamePoints(side!.op, state.rules);
    state.scores[seat]! += points;
    const deltas = [0, 0];
    deltas[seat] = points;
    state.result = { deltas, winner: seat, notes: [{ code: points === 2 ? "mars" : "won", seat, n: points }] };
    state.phase = state.scores[seat]! >= state.rules.matchTo ? "over" : "roundOver";
    if (state.phase === "over") state.winners = [seat];
    state.dice = [];
    emit(state, "finish", seat);
    return state;
  }
  state.turn = 1 - seat;
  state.step = "roll";
  state.dice = [];
  return state;
}

function viewFor(state: TavlaState, seat: number): TavlaView {
  return {
    me: seat,
    players: PLAYERS,
    phase: state.phase,
    turn: state.phase === "play" ? state.turn : null,
    round: state.round,
    scores: state.scores,
    rules: state.rules,
    events: state.events,
    result: state.result,
    winners: state.winners,
    step: state.step,
    dice: state.dice,
    sides: [sideOf(state, 0), sideOf(state, 1)],
    opening: state.opening,
  };
}

export const tavlaGame: GameModule<TavlaState, TavlaView, TavlaMove, TavlaRules> = {
  id: "tavla",
  seats: [PLAYERS],
  fields: TAVLA_FIELDS,
  create,
  acting: (state) => (state.phase === "play" ? [state.turn] : []),
  apply,
  next(input) {
    if (input.phase !== "roundOver") throw new IllegalMove("phase");
    const state = clone(input);
    state.round++;
    setUp(state);
    return state;
  },
  phase: (state) => state.phase,
  viewFor,
  parseMove: parseTavlaMove,
  decide: decideTavla,
};
