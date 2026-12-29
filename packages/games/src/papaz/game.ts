/** Papaz Kimde motoru: 2–4 kişi, destede tek papaz (docs/kurallar/papaz-kimde.md). */
import { ALL_CARD_IDS, type CardId } from "@king/engine";
import { IllegalMove, clone, emit, leaders, randomInt, shuffled, type GameEvent, type GameModule, type Phase, type RoundResult } from "../core.js";
import { rankOf } from "../cards/tricks.js";
import { decidePapaz } from "./ai.js";
import { PAPAZ, PAPAZ_FIELDS, parsePapazMove, withoutPairs, type LastDraw, type PapazMove, type PapazRules, type PapazView } from "./view.js";

export interface PapazState {
  readonly rules: PapazRules;
  readonly players: number;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  dealer: number;
  turn: number;
  /** Bu elde ilk çeken; eski kayıtlarda yok. */
  starter?: number;
  hands: CardId[][];
  out: number[];
  lastDraw: LastDraw | null;
  /** Son çekilen kart: yalnız çekene ve çekilene görünür. */
  lastCard: CardId | null;
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

const DECK = ALL_CARD_IDS.filter((c) => rankOf(c) !== 13 || c === PAPAZ);

/** Bu yönde elinde kart olan ilk oyuncu: 1 sonraki, −1 önceki. */
function neighbour(state: PapazState, seat: number, dir: 1 | -1): number {
  for (let i = 1; i <= state.players; i++) {
    const s = (seat + dir * i + state.players * i) % state.players;
    if (state.hands[s]!.length > 0) return s;
  }
  return seat;
}
const nextIn = (state: PapazState, seat: number): number => neighbour(state, seat, 1);
/** Kartı çekilen: önceki oyuncu. */
const prevIn = (state: PapazState, seat: number): number => neighbour(state, seat, -1);

function settleOut(state: PapazState): void {
  state.hands.forEach((h, seat) => {
    if (h.length === 0 && !state.out.includes(seat)) {
      state.out.push(seat);
      emit(state, "out", seat);
    }
  });
}

function deal(state: PapazState): void {
  const deck = shuffled(state, DECK);
  state.hands = Array.from({ length: state.players }, () => []);
  deck.forEach((card, i) => state.hands[(state.dealer + 1 + i) % state.players]!.push(card));
  state.hands = state.hands.map((h) => shuffled(state, withoutPairs(h)));
  state.out = [];
  state.lastDraw = null;
  state.lastCard = null;
  state.result = null;
  state.phase = "play";
  settleOut(state);
  state.turn = nextIn(state, state.dealer);
  state.starter = state.turn;
  emit(state, "deal", state.dealer);
  checkEnd(state);
}

function checkEnd(state: PapazState): void {
  const left = state.hands.flatMap((h, seat) => (h.length > 0 ? [seat] : []));
  if (left.length > 1) return;
  const loser = left[0] ?? state.hands.findIndex((h) => h.includes(PAPAZ));
  state.scores[loser]!++;
  const deltas = state.scores.map((_, seat) => (seat === loser ? 1 : 0));
  state.result = { deltas, winner: state.out[0] ?? null, notes: [{ code: "loser", seat: loser }] };
  state.phase = state.round + 1 >= state.rules.rounds ? "over" : "roundOver";
  if (state.phase === "over") state.winners = leaders(state.scores, true);
  emit(state, "finish", loser);
}

function create(rules: PapazRules, players: number, seed: number): PapazState {
  const state: PapazState = { rules, players, rng: seed >>> 0, phase: "play", round: 0, scores: Array.from({ length: players }, () => 0), dealer: 0, turn: 0, hands: [], out: [], lastDraw: null, lastCard: null, result: null, winners: null, events: [], eventId: 0 };
  state.dealer = randomInt(state, players);
  deal(state);
  return state;
}

function apply(input: PapazState, seat: number, move: PapazMove): PapazState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  const state = clone(input);
  const from = prevIn(state, seat);
  const source = state.hands[from]!;
  if (move.index >= source.length) throw new IllegalMove("index");
  const [card] = source.splice(move.index, 1) as [CardId];
  const hand = state.hands[seat]!;
  const twin = hand.findIndex((c) => rankOf(c) === rankOf(card));
  let pair: number | null = null;
  let paired: CardId[] | null = null;
  if (twin >= 0) {
    const [mate] = hand.splice(twin, 1) as [CardId];
    pair = rankOf(card);
    paired = [card, mate];
  } else hand.push(card);
  // Çekilenin eli karışır: kimse kartın yerini bilemez.
  state.hands[seat] = shuffled(state, hand);
  state.lastDraw = { from, to: seat, pair, paired };
  state.lastCard = card;
  emit(state, pair === null ? "draw" : "pair", seat, pair ?? from);
  settleOut(state);
  checkEnd(state);
  // Sıra sonraki oyuncuya geçer: o da benden çeker (elim bittiyse benden öncekinden).
  if (state.phase === "play") state.turn = nextIn(state, seat);
  return state;
}

function viewFor(state: PapazState, seat: number): PapazView {
  const draw = state.lastDraw;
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
    hand: [...state.hands[seat]!].sort(),
    handCounts: state.hands.map((h) => h.length),
    target: state.phase === "play" ? prevIn(state, state.turn) : null,
    starter: state.starter ?? null,
    out: state.out,
    lastDraw: draw,
    lost: draw?.from === seat ? state.lastCard : null,
    got: draw?.to === seat ? state.lastCard : null,
  };
}

export const papazGame: GameModule<PapazState, PapazView, PapazMove, PapazRules> = {
  id: "papazKimde",
  seats: [4, 2, 3],
  fields: PAPAZ_FIELDS,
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
  // Çift atılınca masa biraz bekler: hangi kartın hangisiyle eşleştiği görülsün.
  holds: (_before, after) => after.lastDraw !== null && after.lastDraw.pair !== null,
  // Kart elden ele geçer, çiftler atılır: göz izlesin diye bu masa daha yavaş.
  pace: 1.5,
  viewFor,
  parseMove: parsePapazMove,
  decide: decidePapaz,
};
