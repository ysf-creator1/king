/** Kelime Dizmece motoru (docs/kurallar/kelimedizme.md): 15×15 tahta, 7 harf, sözlükten kelimeler; torba bitince biter. */
import { IllegalMove, clone, emit, leaders, randomInt, shuffled, type GameEvent, type GameModule, type Phase, type RoundNote, type RoundResult } from "../core.js";
import { upperTr } from "../words/dictionary.js";
import { decideKelimeDizme } from "./ai.js";
import {
  DIZME_BAG,
  DIZME_CELLS,
  DIZME_RACK,
  DIZME_SWAP_MIN,
  KELIME_DIZME_FIELDS,
  checkPlacement,
  letterPoints,
  parseKelimeDizmeMove,
  stallLimit,
  takeLetters,
  toCell,
  usedLetters,
  type DizmeLast,
  type KelimeDizmeMove,
  type KelimeDizmeRules,
  type KelimeDizmeView,
} from "./view.js";

export interface KelimeDizmeState {
  readonly rules: KelimeDizmeRules;
  readonly players: number;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  turn: number;
  board: number[];
  racks: number[][];
  bag: number[];
  last: DizmeLast | null;
  best: ({ word: string; points: number } | null)[];
  stall: number;
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

function create(rules: KelimeDizmeRules, players: number, seed: number): KelimeDizmeState {
  const state: KelimeDizmeState = {
    rules, players, rng: seed >>> 0, phase: "play", round: 0, scores: Array.from({ length: players }, () => 0), turn: 0, board: Array.from({ length: DIZME_CELLS }, () => 0), racks: [], bag: [], last: null, best: Array.from({ length: players }, () => null), stall: 0, result: null, winners: null, events: [], eventId: 0,
  };
  const bag = shuffled(state, DIZME_BAG);
  state.bag = rules.bag === "half" ? bag.slice(0, 50) : bag;
  state.racks = Array.from({ length: players }, () => state.bag.splice(0, DIZME_RACK));
  state.turn = randomInt(state, players);
  emit(state, "deal", state.turn);
  return state;
}

/** Oyun biter: elde kalan harfler düşülür; harflerini bitiren onları da alır. */
function finish(state: KelimeDizmeState, closer: number | null): void {
  const left = state.racks.map((r) => r.reduce((n, l) => n + letterPoints(l), 0));
  const total = left.reduce((a, b) => a + b, 0);
  state.scores = state.scores.map((s, seat) => s - left[seat]! + (seat === closer ? total : 0));
  const top = state.best.reduce<{ seat: number; points: number } | null>((a, b, seat) => (b && (a === null || b.points > a.points) ? { seat, points: b.points } : a), null);
  const notes: RoundNote[] = [closer === null ? { code: "stalled" } : { code: "emptied", seat: closer, n: total }];
  if (top) notes.push({ code: "best", seat: top.seat, n: top.points });
  state.winners = leaders(state.scores);
  state.result = { deltas: [...state.scores], winner: state.winners.length === 1 ? state.winners[0]! : null, notes };
  state.phase = "over";
  emit(state, "finish", state.winners[0]!);
}

function apply(input: KelimeDizmeState, seat: number, move: KelimeDizmeMove): KelimeDizmeState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  const state = clone(input);
  const rack = state.racks[seat]!;
  if (move.type === "place") {
    const left = takeLetters(rack, usedLetters(move.tiles));
    if (!left) throw new IllegalMove("letters");
    if (new Set(move.tiles.map((t) => t.at)).size !== move.tiles.length || move.tiles.some((t) => state.board[t.at] !== 0)) throw new IllegalMove("cell");
    const check = checkPlacement(state.board, move.tiles);
    if (!check.ok) throw new IllegalMove(check.problem);
    for (const t of move.tiles) state.board[t.at] = toCell(t.letter, t.joker);
    state.scores[seat]! += check.points;
    state.racks[seat] = [...left, ...state.bag.splice(0, DIZME_RACK - left.length)];
    state.last = { seat, cells: move.tiles.map((t) => t.at), words: check.words, points: check.points };
    if ((state.best[seat]?.points ?? -1) < check.points) state.best[seat] = { word: check.words[0]!.word, points: check.points };
    state.stall = 0;
    emit(state, move.tiles.length === DIZME_RACK ? "allLetters" : "word", seat, `${upperTr(check.words[0]!.word)} +${check.points}`);
    if (state.racks[seat].length === 0) {
      finish(state, seat);
      return state;
    }
  } else {
    if (move.type === "swap") {
      if (state.bag.length < DIZME_SWAP_MIN) throw new IllegalMove("bag");
      const left = takeLetters(rack, move.letters);
      if (!left) throw new IllegalMove("letters");
      state.racks[seat] = [...left, ...state.bag.splice(0, move.letters.length)];
      state.bag = shuffled(state, [...state.bag, ...move.letters]);
      emit(state, "swapLetters", seat, move.letters.length);
    } else emit(state, "pass", seat);
    if (++state.stall >= stallLimit(state.players)) {
      finish(state, null);
      return state;
    }
  }
  state.turn = (seat + 1) % state.players;
  return state;
}

function viewFor(state: KelimeDizmeState, seat: number): KelimeDizmeView {
  return {
    me: seat,
    players: state.players,
    phase: state.phase,
    turn: state.phase === "play" ? state.turn : null,
    round: state.round,
    scores: state.scores,
    rules: state.rules,
    events: state.events,
    result: state.result,
    winners: state.winners,
    board: state.board,
    rack: state.racks[seat]!,
    rackCounts: state.racks.map((r) => r.length),
    bag: state.bag.length,
    last: state.last,
    best: state.best,
    stall: state.stall,
  };
}

export const kelimeDizmeGame: GameModule<KelimeDizmeState, KelimeDizmeView, KelimeDizmeMove, KelimeDizmeRules> = {
  id: "kelimeDizme",
  seats: [2, 3, 4],
  fields: KELIME_DIZME_FIELDS,
  needsWords: true,
  create,
  acting: (state) => (state.phase === "play" ? [state.turn] : []),
  apply,
  next() {
    throw new IllegalMove("phase");
  },
  phase: (state) => state.phase,
  viewFor,
  parseMove: parseKelimeDizmeMove,
  decide: decideKelimeDizme,
};
