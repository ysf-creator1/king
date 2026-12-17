/** Okey motoru: 4 kişi, 106 taş, 20'den düşme (docs/kurallar/okey.md). */
import { IllegalMove, clone, emit, leaders, shuffled, type GameEvent, type GameModule, type Phase, type RoundNote, type RoundResult, randomInt } from "../core.js";
import { FAKE, TILE_COUNT, kindOf, okeyFor } from "../tiles/tiles.js";
import { decideOkey } from "./ai.js";
import { OKEY_FIELDS, finishGroups, parseOkeyMove, type OkeyMove, type OkeyReveal, type OkeyRules, type OkeyView } from "./view.js";

const PLAYERS = 4;

export interface OkeyState {
  readonly rules: OkeyRules;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  /** İlk oynayan (15 taş alan). */
  starter: number;
  turn: number;
  step: "draw" | "discard";
  hands: number[][];
  pile: number[];
  indicator: number;
  discards: number[][];
  taken: number[][];
  drawn: number | null;
  /** Her oyuncu kaç taş attı (gösterge yalnız ilk turda gösterilir). */
  discarded: number[];
  shown: number | null;
  result: RoundResult | null;
  reveal: OkeyReveal | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

function deal(state: OkeyState): void {
  const tiles = shuffled(
    state,
    Array.from({ length: TILE_COUNT }, (_, i) => i),
  );
  // Gösterge sahte okey olamaz.
  const at = tiles.findIndex((t) => kindOf(t) !== FAKE);
  state.indicator = tiles.splice(at, 1)[0]!;
  state.hands = Array.from({ length: PLAYERS }, (_, seat) => tiles.splice(0, seat === state.starter ? 15 : 14));
  state.pile = tiles;
  state.turn = state.starter;
  state.step = "discard";
  state.discards = Array.from({ length: PLAYERS }, () => []);
  state.taken = Array.from({ length: PLAYERS }, () => []);
  state.discarded = Array.from({ length: PLAYERS }, () => 0);
  state.drawn = null;
  state.shown = null;
  state.result = null;
  state.reveal = null;
  state.phase = "play";
  emit(state, "deal", state.starter);
}

function create(rules: OkeyRules, _players: number, seed: number): OkeyState {
  const state: OkeyState = {
    rules,
    rng: seed >>> 0,
    phase: "play",
    round: 0,
    scores: Array.from({ length: PLAYERS }, () => rules.startPoints),
    starter: 0,
    turn: 0,
    step: "discard",
    hands: [],
    pile: [],
    indicator: 0,
    discards: [],
    taken: [],
    drawn: null,
    discarded: [],
    shown: null,
    result: null,
    reveal: null,
    winners: null,
    events: [],
    eventId: 0,
  };
  state.starter = randomInt(state, PLAYERS);
  deal(state);
  return state;
}

function endRound(state: OkeyState, winner: number | null, lost: number, notes: RoundNote[]): void {
  const deltas = state.scores.map((_, seat) => (winner === null || seat === winner ? 0 : -lost));
  state.scores = state.scores.map((s, seat) => s + deltas[seat]!);
  state.result = { deltas, winner, notes };
  state.phase = state.scores.some((s) => s <= 0) ? "over" : "roundOver";
  if (state.phase === "over") state.winners = leaders(state.scores);
  emit(state, winner === null ? "draw-round" : "finish", winner ?? -1);
}

const canShow = (state: OkeyState, seat: number): boolean =>
  state.rules.showIndicator &&
  state.phase === "play" &&
  state.turn === seat &&
  state.shown === null &&
  state.discarded[seat] === 0 &&
  state.hands[seat]!.some((t) => kindOf(t) === kindOf(state.indicator));

function apply(input: OkeyState, seat: number, move: OkeyMove): OkeyState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  const state = clone(input);
  const hand = state.hands[seat]!;
  const okey = okeyFor(state.indicator);
  switch (move.type) {
    case "show":
      if (!canShow(state, seat)) throw new IllegalMove("show");
      state.shown = seat;
      state.scores = state.scores.map((s, i) => (i === seat ? s : s - 1));
      emit(state, "show", seat);
      // Son puanı göstergeyle düşen olursa oyun biter.
      if (state.scores.some((s) => s <= 0)) {
        state.result = { deltas: state.scores.map((_, i) => (i === seat ? 0 : -1)), winner: seat, notes: [{ code: "indicator", seat }] };
        state.phase = "over";
        state.winners = leaders(state.scores);
      }
      return state;
    case "draw": {
      if (state.step !== "draw") throw new IllegalMove("step");
      let tile: number;
      if (move.from === "left") {
        const left = state.discards[(seat + PLAYERS - 1) % PLAYERS]!;
        if (left.length === 0) throw new IllegalMove("empty");
        tile = left.pop()!;
        state.taken[seat]!.push(tile);
        emit(state, "take", seat, tile);
      } else {
        tile = state.pile.shift()!;
        emit(state, "draw", seat);
      }
      hand.push(tile);
      state.drawn = tile;
      state.step = "discard";
      return state;
    }
    case "discard": {
      if (state.step !== "discard") throw new IllegalMove("step");
      const at = hand.indexOf(move.tile);
      if (at === -1) throw new IllegalMove("tile");
      hand.splice(at, 1);
      state.taken[seat] = state.taken[seat]!.filter((t) => t !== move.tile);
      state.discards[seat]!.push(move.tile);
      state.discarded[seat]!++;
      state.drawn = null;
      emit(state, "discard", seat, move.tile);
      state.turn = (seat + 1) % PLAYERS;
      state.step = "draw";
      // Ortada taş kalmadı: kimse bitemedi, el yeniden dağıtılır.
      if (state.pile.length === 0) endRound(state, null, 0, [{ code: "pileEmpty" }]);
      return state;
    }
    case "finish": {
      if (state.step !== "discard") throw new IllegalMove("step");
      const groups = hand.includes(move.tile) ? finishGroups(hand, move.tile, okey, state.rules.pairsFinish) : null;
      if (groups === null) throw new IllegalMove("finish");
      const withOkey = kindOf(move.tile) === okey;
      const doubles = state.rules.doubleFinish ? Number(groups.pairs) + Number(withOkey) : 0;
      const notes: RoundNote[] = [{ code: "finished", seat, n: 2 * 2 ** doubles }];
      if (groups.pairs) notes.push({ code: "pairs" });
      if (withOkey) notes.push({ code: "okeyDiscard" });
      state.reveal = { seat, groups: groups.groups, discard: move.tile };
      endRound(state, seat, 2 * 2 ** doubles, notes);
      return state;
    }
  }
}

function viewFor(state: OkeyState, seat: number): OkeyView {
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
    hand: state.hands[seat]!,
    handCounts: state.hands.map((h) => h.length),
    indicator: state.indicator,
    okey: okeyFor(state.indicator),
    pileCount: state.pile.length,
    discards: state.discards,
    taken: state.taken,
    drawn: state.turn === seat ? state.drawn : null,
    canShow: canShow(state, seat),
    reveal: state.reveal,
  };
}

export const okeyGame: GameModule<OkeyState, OkeyView, OkeyMove, OkeyRules> = {
  id: "okey",
  seats: [PLAYERS],
  fields: OKEY_FIELDS,
  create,
  acting: (state) => (state.phase === "play" ? [state.turn] : []),
  apply,
  next(input) {
    if (input.phase !== "roundOver") throw new IllegalMove("phase");
    const state = clone(input);
    state.round++;
    state.starter = (state.starter + 1) % PLAYERS;
    deal(state);
    return state;
  },
  phase: (state) => state.phase,
  viewFor,
  parseMove: parseOkeyMove,
  decide: decideOkey,
};
