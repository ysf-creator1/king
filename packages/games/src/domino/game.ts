/** Domino motoru (docs/kurallar/domino.md): çift altılı takım, 7'şer taş, uç uca zincir; hedef puana kadar el el. */
import { IllegalMove, clone, emit, randomInt, shuffled, type GameEvent, type GameModule, type Phase, type RoundNote, type RoundResult } from "../core.js";
import { decideDomino } from "./ai.js";
import {
  DOMINO_FIELDS,
  DOMINO_HAND,
  DOMINO_SET,
  dominoAllies,
  dominoEnds,
  dominoPlays,
  dominoTeams,
  isDouble,
  parseDominoMove,
  pipSum,
  tilePips,
  type DominoMove,
  type DominoPlaced,
  type DominoRules,
  type DominoTile,
  type DominoView,
} from "./view.js";

export interface DominoState {
  readonly rules: DominoRules;
  readonly players: number;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  turn: number;
  /** Bu eli açan. */
  starter: number;
  hands: DominoTile[][];
  stock: DominoTile[];
  chain: DominoPlaced[];
  start: number;
  opener: DominoTile | null;
  lacks: number[][];
  /** Art arda pas sayısı. */
  passes: number;
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

function deal(state: DominoState, starter: number | null): void {
  const tiles = shuffled(state, DOMINO_SET);
  state.hands = Array.from({ length: state.players }, () => tiles.splice(0, DOMINO_HAND).sort((a, b) => a - b));
  state.stock = tiles;
  state.chain = [];
  state.start = 0;
  state.lacks = state.hands.map(() => []);
  state.passes = 0;
  state.result = null;
  state.phase = "play";
  state.opener = null;
  if (starter === null) {
    // İlk el: en büyük çift açar; kimsede çift yoksa en ağır taş.
    const rank = (t: DominoTile) => (isDouble(t) ? 100 : 0) + tilePips(t) + (t % 7) / 10;
    state.opener = state.hands.flat().reduce((a, b) => (rank(b) > rank(a) ? b : a));
    starter = state.hands.findIndex((h) => h.includes(state.opener!));
  }
  state.starter = starter;
  state.turn = starter;
  emit(state, "deal", starter);
}

function create(rules: DominoRules, players: number, seed: number): DominoState {
  const state: DominoState = {
    rules, players, rng: seed >>> 0, phase: "play", round: 0, scores: Array.from({ length: players }, () => 0), turn: 0, starter: 0, hands: [], stock: [], chain: [], start: 0, opener: null, lacks: [], passes: 0, result: null, winners: null, events: [], eventId: 0,
  };
  // Kimliksiz bir adım: ilk dağıtım tohumun kendisine bağlı kalmasın.
  randomInt(state, 2);
  deal(state, null);
  return state;
}

/** El biter: `closer` taşını bitiren, ya da oyun kapandıysa null. */
function finish(state: DominoState, closer: number | null): void {
  const left = state.hands.map(pipSum);
  const { rules, players } = state;
  let winner = closer;
  const notes: RoundNote[] = [];
  if (closer === null) {
    const low = Math.min(...left);
    const lowest = left.flatMap((v, seat) => (v === low ? [seat] : []));
    const side = dominoAllies(rules, players, lowest[0]!);
    // En az sayı rakipler arasında eşitse el boşa gider.
    winner = lowest.every((s) => side.includes(s)) ? lowest[0]! : null;
    notes.push(winner === null ? { code: "blockedTie", n: low } : { code: "blocked", seat: winner, n: low });
  } else notes.push({ code: "domino", seat: closer });
  const side = winner === null ? [] : dominoAllies(rules, players, winner);
  const gain = winner === null ? 0 : left.reduce((sum, v, seat) => sum + (side.includes(seat) ? 0 : v), 0);
  const deltas = left.map((_, seat) => (side.includes(seat) ? gain : 0));
  deltas.forEach((d, seat) => (state.scores[seat]! += d));
  state.result = { deltas, winner, notes };
  const top = Math.max(...state.scores);
  state.phase = top >= rules.target ? "over" : "roundOver";
  if (state.phase === "over") state.winners = state.scores.flatMap((v, seat) => (v === top ? [seat] : []));
  emit(state, "finish", winner ?? -1);
}

function apply(input: DominoState, seat: number, move: DominoMove): DominoState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  const state = clone(input);
  const hand = state.hands[seat]!;
  const plays = dominoPlays(hand, state.chain, state.opener);
  const ends = state.chain.length > 0 ? [...new Set([state.chain[0]!.a, state.chain.at(-1)!.b])] : [];

  if (move.type === "play") {
    if (!plays.some((p) => p.tile === move.tile && p.end === move.end)) throw new IllegalMove("tile");
    const [x, y] = dominoEnds(move.tile);
    hand.splice(hand.indexOf(move.tile), 1);
    if (state.chain.length === 0) state.chain.push({ tile: move.tile, a: x, b: y, seat });
    else if (move.end === "left") {
      const at = state.chain[0]!.a;
      state.chain.unshift({ tile: move.tile, a: y === at ? x : y, b: at, seat });
      state.start++;
    } else {
      const at = state.chain.at(-1)!.b;
      state.chain.push({ tile: move.tile, a: at, b: x === at ? y : x, seat });
    }
    state.opener = null;
    state.passes = 0;
    emit(state, "play", seat, `${x}-${y}`);
    if (hand.length === 0) {
      finish(state, seat);
      return state;
    }
  } else {
    if (plays.length > 0) throw new IllegalMove("mustPlay");
    const canDraw = state.rules.draw && state.stock.length > 0;
    if (move.type === "draw") {
      if (!canDraw) throw new IllegalMove("stock");
      hand.push(state.stock.pop()!);
      // Yeni taş bilinmiyor: eski eksikler artık kesin değil.
      state.lacks[seat] = [];
      emit(state, "draw", seat);
      return state;
    }
    if (canDraw) throw new IllegalMove("mustDraw");
    state.lacks[seat] = [...new Set([...state.lacks[seat]!, ...ends])];
    state.passes++;
    emit(state, "pass", seat);
    if (state.passes >= state.players) {
      finish(state, null);
      return state;
    }
  }
  state.turn = (seat + 1) % state.players;
  return state;
}

function viewFor(state: DominoState, seat: number): DominoView {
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
    hand: state.hands[seat]!,
    counts: state.hands.map((h) => h.length),
    stock: state.stock.length,
    chain: state.chain,
    start: state.start,
    opener: state.opener,
    lacks: state.lacks,
    shown: state.phase === "play" ? null : state.hands,
  };
}

export const dominoGame: GameModule<DominoState, DominoView, DominoMove, DominoRules> = {
  id: "domino",
  seats: [4, 2, 3],
  fields: DOMINO_FIELDS,
  create,
  acting: (state) => (state.phase === "play" ? [state.turn] : []),
  apply,
  next(input) {
    if (input.phase !== "roundOver") throw new IllegalMove("phase");
    const state = clone(input);
    state.round++;
    // Kazanan açar; el boşa gittiyse bir önceki açanın yanındaki.
    deal(state, state.result!.winner ?? (state.starter + 1) % state.players);
    return state;
  },
  phase: (state) => state.phase,
  partnered: dominoTeams,
  viewFor,
  parseMove: parseDominoMove,
  decide: decideDomino,
};
