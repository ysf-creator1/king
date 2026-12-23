/** Satranç motoru (docs/kurallar/satranc.md): rok, geçerken alma, terfi, mat, pat, 50 hamle, üç tekrar, yetersiz taş. */
import { IllegalMove, clone, emit, randomInt, type GameEvent, type GameModule, type Phase, type RoundNote, type RoundResult } from "../core.js";
import { decideSatranc } from "./ai.js";
import {
  CASTLE_ALL,
  PAWN,
  SATRANC_FIELDS,
  chessKey,
  chessNotation,
  chessSideOf,
  deadPosition,
  inCheck,
  legalChess,
  parseSatrancMove,
  playChess,
  positionOf,
  startChess,
  type ChessMove,
  type ChessSide,
  type SatrancMove,
  type SatrancRules,
  type SatrancView,
} from "./view.js";

export interface SatrancState {
  readonly rules: SatrancRules;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  turn: number;
  white: number;
  board: number[];
  castle: number;
  ep: number;
  quiet: number;
  last: (ChessMove & { seat: number }) | null;
  moves: string[];
  seen: string[];
  check: boolean;
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

function setUp(state: SatrancState): void {
  state.board = startChess();
  state.castle = CASTLE_ALL;
  state.ep = -1;
  state.quiet = 0;
  state.last = null;
  state.moves = [];
  state.turn = state.white;
  state.seen = [chessKey(positionOf(state, 1))];
  state.check = false;
  state.result = null;
  state.phase = "play";
  emit(state, "deal", state.white);
}

/** Oyun biter: `winner` null ise berabere (yarımşar puan). */
function finish(state: SatrancState, winner: number | null, note: RoundNote): void {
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

function apply(input: SatrancState, seat: number, move: SatrancMove): SatrancState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  const state = clone(input);
  const other = 1 - seat;
  if (move.type === "resign") {
    finish(state, other, { code: "resigned", seat });
    return state;
  }
  const side = chessSideOf(state, seat);
  const position = positionOf(state, side);
  const legal = legalChess(position).find((m) => m.from === move.from && m.to === move.to && m.promo === move.promo);
  if (!legal) throw new IllegalMove("move");
  state.moves.push(chessNotation(position, legal));
  const pawn = state.board[legal.from] === side * PAWN;
  const { castle, ep, captured } = playChess(state.board, state, legal);
  const irreversible = pawn || captured !== 0 || castle !== state.castle;
  state.castle = castle;
  state.ep = ep;
  state.quiet = pawn || captured !== 0 ? 0 : state.quiet + 1;
  state.last = { ...legal, seat };
  state.turn = other;
  const foe = -side as ChessSide;
  const after = positionOf(state, foe);
  const key = chessKey(after);
  state.seen = irreversible ? [key] : [...state.seen, key];
  state.check = inCheck(state.board, foe);
  emit(state, state.check ? "check" : captured !== 0 ? "take" : "move", seat, state.moves.at(-1)!);

  if (legalChess(after).length === 0) finish(state, state.check ? seat : null, state.check ? { code: "mate", seat } : { code: "stalemate" });
  else if (deadPosition(state.board)) finish(state, null, { code: "drawDead" });
  else if (state.quiet >= 100) finish(state, null, { code: "drawQuiet", n: 50 });
  else if (state.seen.filter((k) => k === key).length >= 3) finish(state, null, { code: "drawRepeat" });
  return state;
}

function viewFor(state: SatrancState, seat: number): SatrancView {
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
    castle: state.castle,
    ep: state.ep,
    quiet: state.quiet,
    last: state.last,
    moves: state.moves,
    check: state.check,
    seen: state.seen,
  };
}

export const satrancGame: GameModule<SatrancState, SatrancView, SatrancMove, SatrancRules> = {
  id: "satranc",
  seats: [2],
  fields: SATRANC_FIELDS,
  create(rules, _players, seed) {
    const state: SatrancState = {
      rules, rng: seed >>> 0, phase: "play", round: 0, scores: [0, 0], turn: 0, white: 0, board: [], castle: 0, ep: -1, quiet: 0, last: null, moves: [], seen: [], check: false, result: null, winners: null, events: [], eventId: 0,
    };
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
  viewFor,
  parseMove: parseSatrancMove,
  decide: decideSatranc,
};
