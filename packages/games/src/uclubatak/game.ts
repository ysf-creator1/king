/** Gömmeli Batak motoru: 3 kişi, 16'şar kart, dipte 4; ihaleyi alan dibi alır, 4 kart gömer (docs/kurallar/uclubatak.md). */
import { ALL_CARD_IDS, suitOf, type CardId, type Suit } from "@king/engine";
import { IllegalMove, clone, emit, leaders, randomInt, shuffled, type GameEvent, type GameModule, type Phase, type RoundNote, type RoundResult } from "../core.js";
import { legalCards, sortHand, winnerOf, type DoneTrick, type Play } from "../cards/tricks.js";
import { decideUcluBatak } from "./ai.js";
import {
  UCLU_BATAK_FIELDS,
  UCLU_BATAK_HAND,
  UCLU_BATAK_PASS,
  UCLU_BATAK_PLAYERS,
  UCLU_BATAK_TRICKS,
  parseUcluBatakMove,
  ucluBatakLowest,
  type UcluBatakMove,
  type UcluBatakRules,
  type UcluBatakView,
} from "./view.js";

const PLAYERS = UCLU_BATAK_PLAYERS;

export interface UcluBatakState {
  readonly rules: UcluBatakRules;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  dealer: number;
  turn: number;
  step: UcluBatakView["step"];
  hands: CardId[][];
  /** Masada duran dip; alınınca boşalır. */
  kitty: CardId[];
  /** Dipten çıkanlar (alındıktan sonra da hatırlanır). */
  dip: CardId[];
  buried: CardId[];
  bids: (number | null)[];
  declarer: number | null;
  contract: number | null;
  trump: Suit | null;
  broken: boolean;
  trick: Play[];
  history: DoneTrick[];
  tricks: number[];
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

const zeros = () => Array.from({ length: PLAYERS }, () => 0);
const after = (seat: number) => (seat + 1) % PLAYERS;

/** Yeni elin başlangıcı: dağıtımdan önceki boş masa. */
const fresh = () => ({
  step: "bid" as const,
  buried: [],
  bids: Array.from({ length: PLAYERS }, () => null),
  declarer: null,
  contract: null,
  trump: null,
  broken: false,
  trick: [],
  history: [],
  tricks: zeros(),
  result: null,
});

function deal(state: UcluBatakState): void {
  Object.assign(state, fresh());
  const deck = shuffled(state, ALL_CARD_IDS);
  state.hands = Array.from({ length: PLAYERS }, () => deck.splice(0, UCLU_BATAK_HAND));
  state.kitty = deck;
  state.dip = [...deck];
  state.turn = after(state.dealer);
  state.phase = "play";
  emit(state, "deal", state.dealer);
}

function create(rules: UcluBatakRules, _players: number, seed: number): UcluBatakState {
  const state: UcluBatakState = { rules, rng: seed >>> 0, phase: "play", round: 0, scores: zeros(), dealer: 0, turn: 0, hands: [], kitty: [], dip: [], winners: null, events: [], eventId: 0, ...fresh() };
  state.dealer = randomInt(state, PLAYERS);
  deal(state);
  return state;
}

function advanceAuction(state: UcluBatakState): void {
  const { bids, rules } = state;
  const best = Math.max(...bids.map((b) => b ?? UCLU_BATAK_PASS));
  const inPlay = bids.filter((b) => b !== UCLU_BATAK_PASS).length;
  // Herkes geçti: ihale ilk konuşana en düşüğün bir eksiğiyle kalır.
  if (inPlay === 0) return award(state, after(state.dealer), rules.minBid - 1);
  if (best > UCLU_BATAK_PASS && (inPlay === 1 || best === UCLU_BATAK_HAND)) return award(state, bids.indexOf(best), best);
  do state.turn = after(state.turn);
  while (bids[state.turn] === UCLU_BATAK_PASS);
}

function award(state: UcluBatakState, seat: number, contract: number): void {
  state.declarer = seat;
  state.contract = contract;
  state.turn = seat;
  state.step = "trump";
  emit(state, "contract", seat, contract);
}

function takeDip(state: UcluBatakState, seat: number): void {
  state.hands[seat]!.push(...state.kitty);
  state.kitty = [];
}

function scoreRound(state: UcluBatakState): void {
  const { tricks } = state;
  const declarer = state.declarer!;
  const contract = state.contract!;
  const made = tricks[declarer]! >= contract;
  const notes: RoundNote[] = [{ code: made ? "made" : "failed", seat: declarer, n: contract }];
  const deltas = tricks.map((n, seat) => {
    if (seat === declarer) return made ? contract : -contract;
    if (n > 0) return n;
    notes.push({ code: "zero", seat, n: contract });
    return -contract;
  });
  state.scores = state.scores.map((s, seat) => s + deltas[seat]!);
  state.result = { deltas, winner: made ? declarer : null, notes };
  state.phase = state.round + 1 >= state.rules.rounds ? "over" : "roundOver";
  if (state.phase === "over") state.winners = leaders(state.scores);
  emit(state, "finish", state.result.winner ?? -1);
}

function drop(hand: CardId[], card: CardId): void {
  const at = hand.indexOf(card);
  if (at < 0) throw new IllegalMove("card");
  hand.splice(at, 1);
}

function apply(input: UcluBatakState, seat: number, move: UcluBatakMove): UcluBatakState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  if (move.type !== input.step) throw new IllegalMove("step");
  const state = clone(input);
  const hand = state.hands[seat]!;
  switch (move.type) {
    case "bid": {
      const lowest = ucluBatakLowest(state);
      if (move.bid !== UCLU_BATAK_PASS && (lowest === null || move.bid < lowest || move.bid > UCLU_BATAK_HAND)) throw new IllegalMove("bid");
      state.bids[seat] = move.bid;
      // Pas balonu çıkmaz ("pass" olayı değil): oyuncunun kutusunda zaten yazar, balon düğmeleri örterdi.
      emit(state, "bid", seat, move.bid);
      advanceAuction(state);
      return state;
    }
    case "trump":
      state.trump = move.suit;
      state.step = state.rules.open ? "take" : "bury";
      emit(state, "trump", seat, move.suit);
      return state;
    case "take":
      takeDip(state, seat);
      state.step = "bury";
      emit(state, "take", seat);
      return state;
    case "bury":
      if (new Set(move.cards).size !== state.dip.length || move.cards.length !== state.dip.length) throw new IllegalMove("card");
      for (const card of move.cards) drop(hand, card);
      state.buried = [...move.cards];
      if (!state.rules.open) takeDip(state, seat);
      state.step = "play";
      emit(state, "bury", seat);
      return state;
    case "play": {
      if (!legalCards(hand, { trick: state.trick, trump: state.trump, broken: state.broken, rules: UCLU_BATAK_TRICKS }).includes(move.card)) throw new IllegalMove("card");
      drop(hand, move.card);
      state.trick.push({ seat, card: move.card });
      if (suitOf(move.card) === state.trump) state.broken = true;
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
      if (winner === state.declarer && state.tricks[winner] === state.contract) emit(state, "kept", winner, state.contract);
      announceSunk(input, state);
      if (hand.length === 0) scoreRound(state);
      return state;
    }
  }
}

/** İhalecinin sözü artık tutmayacaksa (kalan bütün elleri alsa bile) bir kez duyurulur. */
function announceSunk(before: UcluBatakState, state: UcluBatakState): void {
  const seat = state.declarer!;
  const reach = (s: UcluBatakState, left: number) => s.tricks[seat]! + left;
  const left = UCLU_BATAK_HAND - state.history.length;
  if (reach(state, left) < state.contract! && reach(before, left + 1) >= state.contract!) emit(state, "sunk", seat, state.contract!);
}

function viewFor(state: UcluBatakState, seat: number): UcluBatakView {
  const done = state.phase !== "play";
  const mine = seat === state.declarer;
  const taken = state.kitty.length === 0;
  // Yerden gelen dört kartı herkes görür: ihaleci kartlarını indirince (ya da `open` ayarında koz söylenince).
  const dipShown = taken || state.step === "take";
  return {
    me: seat,
    players: PLAYERS,
    phase: state.phase,
    turn: done ? null : state.turn,
    round: state.round,
    scores: state.scores,
    rules: state.rules,
    events: state.events,
    result: state.result,
    winners: state.winners,
    step: state.step,
    dealer: state.dealer,
    hand: sortHand(state.hands[seat]!, state.trump),
    handCounts: state.hands.map((h) => h.length),
    bids: state.bids,
    declarer: state.declarer,
    contract: state.contract,
    trump: state.trump,
    broken: state.broken,
    dip: done || dipShown ? state.dip : [],
    dipOnTable: !taken,
    buried: done || mine ? state.buried : [],
    trick: state.trick,
    history: state.history,
    tricks: state.tricks,
  };
}

export const ucluBatakGame: GameModule<UcluBatakState, UcluBatakView, UcluBatakMove, UcluBatakRules> = {
  id: "ucluBatak",
  seats: [PLAYERS],
  fields: UCLU_BATAK_FIELDS,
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
  // Dip açılınca masa biraz durur: dört kart sırayla döner, herkes görür.
  holds: (before, after_) => ((after_.step === "take" && before.step !== "take") || (before.step === "bury" && !after_.rules.open) ? 1.6 : after_.history.length > before.history.length),
  viewFor,
  parseMove: parseUcluBatakMove,
  decide: decideUcluBatak,
};
