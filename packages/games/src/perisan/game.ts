/** Perişan motoru: Okey gibi oynanır, puan ceza usulüdür (docs/kurallar/perisan.md). */
import { IllegalMove, clone, emit, leaders, randomInt, shuffled, type GameEvent, type GameModule, type Phase, type RoundNote, type RoundResult } from "../core.js";
import { FAKE, TILE_COUNT, kindOf, okeyFor } from "../tiles/tiles.js";
import { partnerOf } from "../yuzbir/view.js";
import { decidePerisan } from "./ai.js";
import {
  FINISH_BONUS,
  PAIRS_FACTOR,
  READY_PENALTY,
  PERISAN_FIELDS,
  finishWith,
  isPartnerGame,
  multiplierFor,
  parsePerisanMove,
  penaltyOf,
  showBonusFor,
  type PerisanMove,
  type PerisanPenalty,
  type PerisanReveal,
  type PerisanRules,
  type PerisanView,
} from "./view.js";

const PLAYERS = 4;

export interface PerisanState {
  readonly rules: PerisanRules;
  rng: number;
  phase: Phase;
  round: number;
  /** Pat olup tekrar oynanan el sayısı (sayılan el: round - pats). */
  pats: number;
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
  /** Bu elde göstergeyi gösteren ve aldığı (eksi puan, pozitif yazılır). */
  shown: number | null;
  showBonus: number;
  result: RoundResult | null;
  reveal: PerisanReveal | null;
  penalties: (PerisanPenalty | null)[] | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

function deal(state: PerisanState): void {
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
  state.drawn = null;
  state.shown = null;
  state.showBonus = 0;
  state.result = null;
  state.reveal = null;
  state.penalties = null;
  state.phase = "play";
  emit(state, "deal", state.starter);
}

function create(rules: PerisanRules, _players: number, seed: number): PerisanState {
  const state = { rules, rng: seed >>> 0, round: 0, pats: 0, scores: [0, 0, 0, 0], starter: 0, winners: null, events: [], eventId: 0 } as unknown as PerisanState;
  state.starter = randomInt(state, PLAYERS);
  deal(state);
  return state;
}

/**
 * Eli kapatır. `winner` null: ortadaki taşlar bitti, kimse açamadı; el pat olur, kimse ceza
 * almaz, gösterge ödülü geri alınır ve el tekrar oynanır. `doubled`: okey atarak ya da çiftle
 * bitiş; biten −200 alır, rakiplerin cezası iki katıdır. Eli bitmiş ama açamamış oyuncu düz
 * 1000 yazar (o da katlanır). Çifte giden (en az kalan dizilişi çiftlerle) bitmeyenin cezası ayrıca
 * iki katıdır; bitişin katıyla üst üste biner (4 kat). Gösterge ödülü gösterildiği an yazılmıştı; burada yalnız el
 * özetine eklenir.
 */
function endRound(state: PerisanState, winner: number | null, doubled: boolean, notes: RoundNote[]): void {
  if (winner === null) {
    if (state.shown !== null) state.scores[state.shown]! += state.showBonus;
    state.penalties = null;
    state.result = { deltas: [0, 0, 0, 0], winner: null, notes };
    state.phase = "roundOver";
    emit(state, "draw-round", -1);
    return;
  }
  const okey = okeyFor(state.indicator);
  const multiplier = multiplierFor(okey);
  const factor = doubled ? 2 : 1;
  const spared = (seat: number) => seat === winner || (isPartnerGame(state.rules) && seat === partnerOf(winner));
  state.penalties = state.hands.map((hand, seat) => {
    if (spared(seat)) return null;
    const penalty = penaltyOf(hand, okey);
    return penalty.sum === 0 ? { ...penalty, ready: true } : penalty;
  });
  const gained = state.penalties.map((penalty, seat) => {
    if (seat === winner) return -FINISH_BONUS * factor;
    if (!penalty) return 0;
    return (penalty.ready ? READY_PENALTY : penalty.sum * multiplier) * factor * (penalty.pairs ? PAIRS_FACTOR : 1);
  });
  state.penalties.forEach((penalty, seat) => {
    if (penalty?.ready) notes.push({ code: penalty.pairs ? "readyPairs" : "ready", seat, n: gained[seat]! });
    else if (penalty && penalty.sum > 0) notes.push({ code: penalty.pairs ? "penaltyPairs" : "penalty", seat, n: gained[seat]! });
  });
  if (state.shown !== null) notes.push({ code: "indicator", seat: state.shown, n: state.showBonus });
  state.scores = state.scores.map((s, seat) => s + gained[seat]!);
  const deltas = gained.map((d, seat) => d - (seat === state.shown ? state.showBonus : 0));
  state.result = { deltas, winner, notes };
  state.phase = state.round - state.pats + 1 >= state.rules.rounds ? "over" : "roundOver";
  if (state.phase === "over") {
    const totals = isPartnerGame(state.rules) ? state.scores.map((s, seat) => s + state.scores[partnerOf(seat)]!) : state.scores;
    state.winners = leaders(totals, true);
  }
  emit(state, "finish", winner);
}

const canShow = (state: PerisanState, seat: number): boolean =>
  state.phase === "play" && state.turn === seat && state.shown === null && state.hands[seat]!.some((t) => t !== state.indicator && kindOf(t) === kindOf(state.indicator));

function apply(input: PerisanState, seat: number, move: PerisanMove): PerisanState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  const state = clone(input);
  const hand = state.hands[seat]!;
  const okey = okeyFor(state.indicator);
  switch (move.type) {
    case "show": {
      if (!canShow(state, seat)) throw new IllegalMove("show");
      const bonus = showBonusFor(okey);
      state.shown = seat;
      state.showBonus = bonus;
      state.scores[seat]! -= bonus;
      emit(state, "show", seat);
      return state;
    }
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
      state.drawn = null;
      emit(state, "discard", seat, move.tile);
      state.turn = (seat + 1) % PLAYERS;
      state.step = "draw";
      // Ortada taş kalmadı, kimse açamadı: el pat, tekrar oynanır.
      if (state.pile.length === 0) endRound(state, null, false, [{ code: "pileEmpty" }]);
      return state;
    }
    case "finish": {
      if (state.step !== "discard") throw new IllegalMove("step");
      const groups = hand.includes(move.tile) ? finishWith(hand, move.tile, okey) : null;
      if (groups === null) throw new IllegalMove("finish");
      const withOkey = kindOf(move.tile) === okey;
      const doubled = groups.pairs || withOkey;
      const notes: RoundNote[] = [{ code: "finished", seat, n: FINISH_BONUS * (doubled ? 2 : 1) }];
      if (groups.pairs) notes.push({ code: "pairs" });
      if (withOkey) notes.push({ code: "okeyDiscard" });
      hand.splice(hand.indexOf(move.tile), 1);
      state.reveal = { seat, groups: groups.groups, discard: move.tile };
      endRound(state, seat, doubled, notes);
      return state;
    }
  }
}

function viewFor(state: PerisanState, seat: number): PerisanView {
  const okey = okeyFor(state.indicator);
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
    okey,
    multiplier: multiplierFor(okey),
    pileCount: state.pile.length,
    discards: state.discards,
    taken: state.taken,
    drawn: state.turn === seat ? state.drawn : null,
    canShow: canShow(state, seat),
    shown: state.shown,
    reveal: state.reveal,
    penalties: state.phase === "play" ? null : state.penalties,
    hands: state.phase === "play" ? null : state.hands,
    handNo: state.round - state.pats,
  };
}

export const perisanGame: GameModule<PerisanState, PerisanView, PerisanMove, PerisanRules> = {
  id: "perisan",
  seats: [PLAYERS],
  fields: PERISAN_FIELDS,
  partnered: (rules) => isPartnerGame(rules),
  create,
  acting: (state) => (state.phase === "play" ? [state.turn] : []),
  apply,
  next(input) {
    if (input.phase !== "roundOver") throw new IllegalMove("phase");
    const state = clone(input);
    // Pat olan el sayılmaz ve aynı oyuncu yeniden başlar; `round` yine artar (el kimliği).
    if (state.result?.winner === null) state.pats++;
    else state.starter = (state.starter + 1) % PLAYERS;
    state.round++;
    deal(state);
    return state;
  },
  phase: (state) => state.phase,
  viewFor,
  parseMove: parsePerisanMove,
  decide: decidePerisan,
};
