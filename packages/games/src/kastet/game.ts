/** Kastet motoru (docs/kurallar/kastet.md): yer ortak; ya yere taş konur ya bir taş çekilir, taş atılmaz. */
import { IllegalMove, clone, emit, leaders, randomInt, shuffled, type GameEvent, type GameModule, type Phase, type RoundResult } from "../core.js";
import { FAKE, TILE_COUNT, kindOf, okeyFor } from "../tiles/tiles.js";
import { decideKastet } from "./ai.js";
import { kastetMeld, kastetPenalty, matchKastet } from "./arrange.js";
import {
  KASTET_FIELDS,
  KASTET_FINISH,
  KASTET_FULL,
  KASTET_HAND,
  kastetPartners,
  kastetProblem,
  parseKastetMove,
  type KastetGroup,
  type KastetMove,
  type KastetRules,
  type KastetView,
} from "./view.js";

export interface KastetState {
  readonly rules: KastetRules;
  readonly players: number;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  dealer: number;
  turn: number;
  hands: number[][];
  pile: number[];
  indicator: number;
  okey: number;
  table: KastetGroup[];
  nextId: number;
  laid: { seat: number; tiles: number[] } | null;
  drawn: (number | null)[];
  /** Art arda pas sayısı. */
  passes: number;
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

function deal(state: KastetState): void {
  const tiles = shuffled(state, Array.from({ length: TILE_COUNT }, (_, i) => i));
  // Gösterge sahte okey olamaz.
  const at = tiles.findIndex((t) => kindOf(t) !== FAKE);
  state.indicator = tiles.splice(at, 1)[0]!;
  state.okey = okeyFor(state.indicator);
  state.hands = Array.from({ length: state.players }, () => tiles.splice(0, KASTET_HAND));
  state.pile = tiles;
  state.table = [];
  state.nextId = 1;
  state.laid = null;
  state.drawn = state.hands.map(() => null);
  state.passes = 0;
  state.result = null;
  state.phase = "play";
  state.turn = (state.dealer + 1) % state.players;
  emit(state, "deal", state.dealer);
}

function create(rules: KastetRules, players: number, seed: number): KastetState {
  const state: KastetState = {
    rules, players, rng: seed >>> 0, phase: "play", round: 0, scores: Array.from({ length: players }, () => 0), dealer: 0, turn: 0, hands: [], pile: [], indicator: 0, okey: 0, table: [], nextId: 1, laid: null, drawn: [], passes: 0, result: null, winners: null, events: [], eventId: 0,
  };
  state.dealer = randomInt(state, players);
  deal(state);
  return state;
}

function finish(state: KastetState, winner: number | null): void {
  const deltas = state.hands.map((hand, seat) => (seat === winner ? KASTET_FINISH : kastetPenalty(hand, state.okey)));
  deltas.forEach((d, seat) => (state.scores[seat]! += d));
  state.result = { deltas, winner, notes: [winner === null ? { code: "blocked" } : { code: "finished", seat: winner, n: -KASTET_FINISH }] };
  state.phase = state.round + 1 >= state.rules.rounds ? "over" : "roundOver";
  if (state.phase === "over") {
    const totals = kastetPartners(state.rules, state.players) ? state.scores.map((s, seat) => s + state.scores[(seat + 2) % 4]!) : state.scores;
    state.winners = leaders(totals, true);
  }
  emit(state, "finish", winner ?? -1);
}

function apply(input: KastetState, seat: number, move: KastetMove): KastetState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  const state = clone(input);
  const hand = state.hands[seat]!;
  const canDraw = state.pile.length > 0 && hand.length < KASTET_FULL;
  if (move.type === "lay") {
    const problem = kastetProblem(state.table, hand, move.groups, state.okey);
    if (problem) throw new IllegalMove(problem);
    const before = state.table;
    const groups = move.groups.map((g) => [...kastetMeld(g, state.okey)!.tiles]);
    const matched = matchKastet(before.map((g) => g.tiles), groups);
    state.table = groups.map((tiles, k) => ({ id: matched[k] === null ? state.nextId++ : before[matched[k]!]!.id, tiles }));
    const down = new Set(groups.flat());
    const laid = hand.filter((t) => down.has(t));
    state.hands[seat] = hand.filter((t) => !down.has(t));
    state.laid = { seat, tiles: laid };
    state.drawn[seat] = null;
    state.passes = 0;
    emit(state, "lay", seat, laid.length);
    if (state.hands[seat].length === 0) {
      finish(state, seat);
      return state;
    }
  } else if (move.type === "draw") {
    if (!canDraw) throw new IllegalMove(state.pile.length === 0 ? "pile" : "full");
    const tile = state.pile.pop()!;
    hand.push(tile);
    state.drawn[seat] = tile;
    state.passes = 0;
    emit(state, "draw", seat);
  } else {
    if (canDraw) throw new IllegalMove("mustDraw");
    state.passes++;
    emit(state, "pass", seat);
    // Kimse taş koyamıyor ve çekemiyor: el biter, herkes elindekini yazar.
    if (state.passes >= state.players) {
      finish(state, null);
      return state;
    }
  }
  state.turn = (seat + 1) % state.players;
  return state;
}

function viewFor(state: KastetState, seat: number): KastetView {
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
    handCounts: state.hands.map((h) => h.length),
    indicator: state.indicator,
    okey: state.okey,
    pileCount: state.pile.length,
    table: state.table,
    laid: state.laid,
    drawn: state.drawn[seat]!,
    hands: state.phase === "play" ? null : state.hands,
  };
}

export const kastetGame: GameModule<KastetState, KastetView, KastetMove, KastetRules> = {
  id: "kastet",
  seats: [4, 3, 2],
  fields: KASTET_FIELDS,
  create,
  acting: (state) => (state.phase === "play" ? [state.turn] : []),
  apply,
  next(input) {
    if (input.phase !== "roundOver") throw new IllegalMove("phase");
    const state = clone(input);
    state.round++;
    state.dealer = (state.dealer + 1) % state.players;
    deal(state);
    return state;
  },
  phase: (state) => state.phase,
  partnered: kastetPartners,
  viewFor,
  parseMove: parseKastetMove,
  decide: decideKastet,
};
