/** Pis Yedili motoru: 2–4 kişi, 52 kart (docs/kurallar/pis-yedili.md). */
import { ALL_CARD_IDS, type CardId, type Suit } from "@king/engine";
import { IllegalMove, clone, emit, leaders, randomInt, shuffled, type GameEvent, type GameModule, type Phase, type RoundResult } from "../core.js";
import { rankOf, suitOf } from "../cards/tricks.js";
import { decidePisYedili } from "./ai.js";
import { ACE, EIGHT, JACK, PIS_YEDILI_FIELDS, SEVEN, TEN, canPlay, parsePisYediliMove, penalty, pisYediliNext, type PisYediliMove, type PisYediliRules, type PisYediliView } from "./view.js";

export interface PisYediliState {
  readonly rules: PisYediliRules;
  readonly players: number;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  dealer: number;
  turn: number;
  deck: CardId[];
  hands: CardId[][];
  discards: CardId[];
  suit: Suit;
  pending: number;
  drawn: CardId | null;
  /** Herkesin gördüğü: kim hangi renk istenirken (cezasız) kart çekti. Gizli ele bakılmadan yazılır. */
  lacking: Suit[][];
  /** Üst üste kaç oyuncu oynayamadan geçti (deste ve yığın tükenmiş): herkes geçerse el kilitlenir. */
  passes?: number;
  /** Yön: 1 sağa, −1 sola; 10 değiştirir. Eski kayıtta yoktur (sağa). */
  dir?: 1 | -1;
  /** Kim "Tek" dedi. Eski kayıtta yoktur: o el "Tek" aranmaz. */
  said?: boolean[];
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

const next = (state: PisYediliState, seat: number, steps = 1) => pisYediliNext({ players: state.players, dir: state.dir ?? 1 }, seat, steps);

function deal(state: PisYediliState): void {
  state.deck = shuffled(state, ALL_CARD_IDS);
  state.hands = Array.from({ length: state.players }, () => state.deck.splice(0, state.rules.handSize));
  // Açılan kart özel olmasın (7, 8, 10, vale, as): sıradan bir kartla başlanır.
  let at = state.deck.findIndex((c) => ![SEVEN, EIGHT, TEN, JACK, ACE].includes(rankOf(c)));
  if (at === -1) at = 0;
  state.discards = state.deck.splice(at, 1);
  state.suit = suitOf(state.discards[0]!);
  state.pending = 0;
  state.drawn = null;
  state.lacking = Array.from({ length: state.players }, () => []);
  state.passes = 0;
  state.dir = 1;
  state.said = Array.from({ length: state.players }, () => false);
  state.turn = next(state, state.dealer);
  state.result = null;
  state.phase = "play";
  emit(state, "deal", state.dealer);
}

function create(rules: PisYediliRules, players: number, seed: number): PisYediliState {
  const state: PisYediliState = {
    rules,
    players,
    rng: seed >>> 0,
    phase: "play",
    round: 0,
    scores: Array.from({ length: players }, () => 0),
    dealer: 0,
    turn: 0,
    deck: [],
    hands: [],
    discards: [],
    suit: "S",
    pending: 0,
    drawn: null,
    lacking: [],
    result: null,
    winners: null,
    events: [],
    eventId: 0,
  };
  state.dealer = randomInt(state, players);
  deal(state);
  return state;
}

/** Deste biterse atılanlar (üstteki hariç) karılıp deste olur. */
function drawOne(state: PisYediliState, seat: number): CardId | null {
  if (state.deck.length === 0 && state.discards.length > 1) {
    const top = state.discards.pop()!;
    state.deck = shuffled(state, state.discards);
    state.discards = [top];
    emit(state, "reshuffle", seat);
  }
  const card = state.deck.shift() ?? null;
  if (card !== null) {
    state.hands[seat]!.push(card);
    // Eli büyüyenin "Tek"i düşer: yine tek karta inerse yeniden söyler.
    if (state.said) state.said[seat] = false;
  }
  return card;
}

const view = (state: PisYediliState) => ({ top: state.discards.at(-1)!, suit: state.suit, pending: state.pending, rules: state.rules });

/**
 * El biter. `winner` null: el kilitlendi (deste ve yığın tükendi, herkes bir tur oynamadan geçti):
 * herkes elindeki kartların cezasını yazar. Biri 101 cezaya ulaşınca (101 dahil) oyun biter.
 */
function endRound(state: PisYediliState, winner: number | null, last: CardId | null): void {
  const double = last !== null && (rankOf(last) === JACK || rankOf(last) === SEVEN);
  const deltas = state.hands.map((h, seat) => (seat === winner ? 0 : h.reduce((sum, c) => sum + penalty(c), 0) * (double ? 2 : 1)));
  state.scores = state.scores.map((s, seat) => s + deltas[seat]!);
  const notes = winner === null ? [{ code: "blocked" }] : [{ code: "finished", seat: winner }, ...(double ? [{ code: "double" }] : [])];
  state.result = { deltas, winner, notes };
  state.phase = state.scores.some((s) => s >= state.rules.target) ? "over" : "roundOver";
  if (state.phase === "over") state.winners = leaders(state.scores, true);
  emit(state, winner === null ? "draw-round" : "finish", winner ?? -1);
}

function apply(input: PisYediliState, seat: number, move: PisYediliMove): PisYediliState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  const state = clone(input);
  const hand = state.hands[seat]!;
  switch (move.type) {
    case "draw": {
      if (state.drawn !== null) throw new IllegalMove("drawn");
      if (state.pending > 0) {
        const n = state.pending;
        for (let i = 0; i < n; i++) drawOne(state, seat);
        state.pending = 0;
        emit(state, "penaltyDraw", seat, n);
        state.turn = next(state, seat);
        return state;
      }
      // Masadaki herkes yalnız "bu renk istenirken çekti" diye görür; blöf mü, kartı mı yok bilinmez.
      if (!state.lacking[seat]!.includes(state.suit)) state.lacking[seat]!.push(state.suit);
      const card = drawOne(state, seat);
      emit(state, "draw", seat);
      if (card !== null && canPlay(card, view(state))) {
        state.drawn = card;
        state.passes = 0;
        return state;
      }
      // Çekecek kart kalmadı: herkes bir tur oynamadan geçerse el kilitlenir.
      state.passes = card === null ? (state.passes ?? 0) + 1 : 0;
      if (state.passes >= state.players) {
        endRound(state, null, null);
        return state;
      }
      state.turn = next(state, seat);
      return state;
    }
    case "pass":
      if (state.drawn === null) throw new IllegalMove("pass");
      state.drawn = null;
      state.turn = next(state, seat);
      return state;
    case "play": {
      if (state.drawn !== null && move.card !== state.drawn) throw new IllegalMove("drawn");
      const at = hand.indexOf(move.card);
      if (at === -1 || !canPlay(move.card, view(state))) throw new IllegalMove("card");
      // Son kartını "Tek" demeden atamaz.
      if (hand.length === 1 && state.said && !state.said[seat]) throw new IllegalMove("tek");
      const rank = rankOf(move.card);
      if (rank === JACK && move.suit === undefined) throw new IllegalMove("suit");
      hand.splice(at, 1);
      state.discards.push(move.card);
      state.drawn = null;
      state.passes = 0;
      state.suit = rank === JACK ? move.suit! : suitOf(move.card);
      state.lacking = state.lacking.map((l) => l.filter((s) => s !== state.suit || l === state.lacking[seat]));
      state.lacking[seat] = state.lacking[seat]!.filter((s) => s !== suitOf(move.card));
      const turns = rank === TEN && state.players > 2;
      emit(state, rank === JACK ? "jack" : rank === SEVEN ? "seven" : rank === ACE ? "ace" : turns ? "reverse" : rank === EIGHT && state.rules.eightSkips ? "skip" : "play", seat, rank === JACK ? state.suit : move.card);
      if (hand.length === 1 && state.said) {
        state.said[seat] = move.tek === true;
        if (move.tek) emit(state, "tek", seat);
      }
      if (hand.length === 0) {
        endRound(state, seat, move.card);
        return state;
      }
      if (rank === SEVEN) state.pending += state.rules.sevenDraw;
      if (turns) state.dir = state.dir === -1 ? 1 : -1;
      if (rank === ACE) {
        // Herkes birer kart çeker, atan bir daha oynar.
        for (let i = 1; i < state.players; i++) drawOne(state, next(state, seat, i));
        return state;
      }
      state.turn = next(state, seat, rank === EIGHT && state.rules.eightSkips ? 2 : 1);
      return state;
    }
  }
}

function viewFor(state: PisYediliState, seat: number): PisYediliView {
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
    dealer: state.dealer,
    dir: state.dir ?? 1,
    said: state.said ?? state.hands.map(() => true),
    deckCount: state.deck.length,
    top: state.discards.at(-1)!,
    suit: state.suit,
    pending: state.pending,
    drawn: state.turn === seat ? state.drawn : null,
    lacking: state.lacking,
    discards: state.discards,
    revealed: state.phase === "play" ? null : state.hands,
  };
}

export const pisYediliGame: GameModule<PisYediliState, PisYediliView, PisYediliMove, PisYediliRules> = {
  id: "pisYedili",
  seats: [4, 2, 3],
  fields: PIS_YEDILI_FIELDS,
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
  viewFor,
  parseMove: parsePisYediliMove,
  decide: decidePisYedili,
};
