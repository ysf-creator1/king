/** 3-5-8 motoru: 3 kişi, 52 kart, 16'şar kart ve dipte 4 (docs/kurallar/3-5-8.md). */
import { ALL_CARD_IDS, type CardId, type Suit } from "@king/engine";
import { IllegalMove, clone, emit, leaders, randomInt, shuffled, type GameEvent, type GameModule, type Phase, type RoundNote, type RoundResult } from "../core.js";
import { legalCards, sortHand, winnerOf, type DoneTrick, type Play } from "../cards/tricks.js";
import { decideUcBesSekiz } from "./ai.js";
import {
  HAND_SIZE,
  PLAYERS,
  TRICK_RULES,
  UC_BES_SEKIZ_FIELDS,
  exchangesFor,
  parseUcBesSekizMove,
  returnFor,
  targetOf,
  type Exchange,
  type UcBesSekizMove,
  type UcBesSekizRules,
  type UcBesSekizView,
} from "./view.js";

export interface UcBesSekizState {
  readonly rules: UcBesSekizRules;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  dealer: number;
  turn: number;
  step: UcBesSekizView["step"];
  hands: CardId[][];
  kitty: CardId[];
  buried: CardId[];
  exchanges: Exchange[];
  lastSwap: { from: number; to: number; gave: CardId; got: CardId } | null;
  trump: Suit | null;
  trick: Play[];
  history: DoneTrick[];
  tricks: number[];
  /** Önceki dağıtımın farkları (değişim için). */
  last: number[] | null;
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

const zeros = () => Array.from({ length: PLAYERS }, () => 0);
const after = (seat: number) => (seat + 1) % PLAYERS;

function deal(state: UcBesSekizState): void {
  const deck = shuffled(state, ALL_CARD_IDS);
  state.hands = Array.from({ length: PLAYERS }, () => deck.splice(0, HAND_SIZE));
  state.kitty = deck;
  state.buried = [];
  state.trump = null;
  state.trick = [];
  state.history = [];
  state.tricks = zeros();
  state.result = null;
  state.lastSwap = null;
  state.phase = "play";
  state.exchanges = state.rules.exchange && state.last ? exchangesFor(state.last, state.dealer) : [];
  emit(state, "deal", state.dealer);
  if (state.exchanges.length > 0) {
    state.step = "give";
    state.turn = state.exchanges[0]!.from;
  } else toTrump(state);
}

function toTrump(state: UcBesSekizState): void {
  state.step = "trump";
  state.turn = state.dealer;
}

function create(rules: UcBesSekizRules, _players: number, seed: number): UcBesSekizState {
  const state: UcBesSekizState = {
    rules,
    rng: seed >>> 0,
    phase: "play",
    round: 0,
    scores: zeros(),
    dealer: 0,
    turn: 0,
    step: "trump",
    hands: [],
    kitty: [],
    buried: [],
    exchanges: [],
    lastSwap: null,
    trump: null,
    trick: [],
    history: [],
    tricks: zeros(),
    last: null,
    result: null,
    winners: null,
    events: [],
    eventId: 0,
  };
  state.dealer = randomInt(state, PLAYERS);
  deal(state);
  return state;
}

function scoreRound(state: UcBesSekizState): void {
  const deltas = state.tricks.map((n, seat) => n - targetOf(state.dealer, seat));
  const notes: RoundNote[] = deltas.map((d, seat) => ({ code: d > 0 ? "over" : d < 0 ? "under" : "exact", seat, n: Math.abs(d) }));
  state.scores = state.scores.map((s, seat) => s + deltas[seat]!);
  state.last = deltas;
  const best = leaders(deltas);
  state.result = { deltas, winner: best.length === 1 ? best[0]! : null, notes };
  state.phase = state.round + 1 >= state.rules.rounds ? "over" : "roundOver";
  if (state.phase === "over") state.winners = leaders(state.scores);
  emit(state, "finish", state.result.winner ?? -1);
}

function take(hand: CardId[], card: CardId): void {
  const at = hand.indexOf(card);
  if (at < 0) throw new IllegalMove("card");
  hand.splice(at, 1);
}

function apply(input: UcBesSekizState, seat: number, move: UcBesSekizMove): UcBesSekizState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  if (move.type !== input.step) throw new IllegalMove("step");
  const state = clone(input);
  switch (move.type) {
    case "give": {
      const { to } = state.exchanges.shift()!;
      take(state.hands[seat]!, move.card);
      const back = returnFor(state.hands[to]!, move.card);
      state.hands[to]!.push(move.card);
      take(state.hands[to]!, back);
      state.hands[seat]!.push(back);
      state.lastSwap = { from: seat, to, gave: move.card, got: back };
      emit(state, "give", seat, to);
      if (state.exchanges.length > 0) state.turn = state.exchanges[0]!.from;
      else toTrump(state);
      return state;
    }
    case "trump":
      state.trump = move.suit;
      state.hands[seat]!.push(...state.kitty);
      state.kitty = [];
      state.step = "discard";
      emit(state, "trump", seat, move.suit);
      return state;
    case "discard":
      take(state.hands[seat]!, move.card);
      state.buried.push(move.card);
      if (state.hands[seat]!.length === HAND_SIZE) {
        // İlk kartı kozu söyleyen (8 alacak olan) atar; sıra zaten onda.
        state.step = "play";
      }
      return state;
    case "play": {
      const hand = state.hands[seat]!;
      if (!legalCards(hand, { trick: state.trick, trump: state.trump, broken: true, rules: TRICK_RULES }).includes(move.card)) throw new IllegalMove("card");
      take(hand, move.card);
      state.trick.push({ seat, card: move.card });
      emit(state, "play", seat, move.card);
      if (state.trick.length < PLAYERS) {
        state.turn = after(seat);
        return state;
      }
      const winner = winnerOf(state.trick, state.trump);
      state.history.push({ plays: state.trick, winner });
      state.trick = [];
      state.tricks[winner]!++;
      state.turn = winner;
      emit(state, "trick", winner);
      if (hand.length === 0) scoreRound(state);
      return state;
    }
  }
}

function viewFor(state: UcBesSekizState, seat: number): UcBesSekizView {
  const swap = state.lastSwap;
  const mine = swap !== null && (swap.from === seat || swap.to === seat);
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
    dealer: state.dealer,
    targets: Array.from({ length: PLAYERS }, (_, s) => targetOf(state.dealer, s)),
    hand: sortHand(state.hands[seat]!, state.trump),
    handCounts: state.hands.map((h) => h.length),
    exchanges: state.exchanges,
    lastSwap: swap === null ? null : { from: swap.from, to: swap.to, gave: mine ? swap.gave : null, got: mine ? swap.got : null },
    trump: state.trump,
    buried: seat === state.dealer ? state.buried : [],
    trick: state.trick,
    history: state.history,
    tricks: state.tricks,
  };
}

export const ucBesSekizGame: GameModule<UcBesSekizState, UcBesSekizView, UcBesSekizMove, UcBesSekizRules> = {
  id: "ucBesSekiz",
  seats: [PLAYERS],
  fields: UC_BES_SEKIZ_FIELDS,
  create,
  acting: (state) => (state.phase === "play" ? [state.turn] : []),
  apply,
  next(input) {
    if (input.phase !== "roundOver") throw new IllegalMove("phase");
    const state = clone(input);
    state.round++;
    state.dealer = after(state.dealer);
    deal(state);
    return state;
  },
  phase: (state) => state.phase,
  holds: (before, after_) => after_.history.length > before.history.length,
  viewFor,
  parseMove: parseUcBesSekizMove,
  decide: decideUcBesSekiz,
};
