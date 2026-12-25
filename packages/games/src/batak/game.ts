/** Batak motoru: 4 kişi, 52 kart, ihale, 13 el (docs/kurallar/batak.md). */
import { ALL_CARD_IDS, suitOf, type CardId, type Suit } from "@king/engine";
import { IllegalMove, clone, emit, leaders, randomInt, shuffled, type GameEvent, type GameModule, type Phase, type RoundNote, type RoundResult } from "../core.js";
import { legalCards, sortHand, winnerOf, type DoneTrick, type Play } from "../cards/tricks.js";
import { decideBatak } from "./ai.js";
import { BATAK_FIELDS, PASS, isTeamGame, lowestBid, openSeatOf, parseBatakMove, playerFor, sideTricks, teamsOf, trickRules, type BatakMove, type BatakRules, type BatakView } from "./view.js";

const PLAYERS = 4;

export interface BatakState {
  readonly rules: BatakRules;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  dealer: number;
  turn: number;
  step: "bid" | "trump" | "play";
  hands: CardId[][];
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

function deal(state: BatakState): void {
  const deck = shuffled(state, ALL_CARD_IDS);
  state.hands = Array.from({ length: PLAYERS }, () => deck.splice(0, 13));
  state.turn = after(state.dealer);
  state.step = "bid";
  state.bids = Array.from({ length: PLAYERS }, () => null);
  state.declarer = null;
  state.contract = null;
  state.trump = state.rules.mode === "spades" ? "S" : null;
  state.broken = false;
  state.trick = [];
  state.history = [];
  state.tricks = zeros();
  state.result = null;
  state.phase = "play";
  emit(state, "deal", state.dealer);
}

function create(rules: BatakRules, _players: number, seed: number): BatakState {
  const state: BatakState = {
    rules,
    rng: seed >>> 0,
    phase: "play",
    round: 0,
    scores: zeros(),
    dealer: 0,
    turn: 0,
    step: "bid",
    hands: [],
    bids: [],
    declarer: null,
    contract: null,
    trump: null,
    broken: false,
    trick: [],
    history: [],
    tricks: zeros(),
    result: null,
    winners: null,
    events: [],
    eventId: 0,
  };
  state.dealer = randomInt(state, PLAYERS);
  deal(state);
  return state;
}

/** İhale sürüyorsa sıradaki konuşmacı; bittiyse ihaleyi kazanan kozu söyler. */
function advanceAuction(state: BatakState): void {
  const { bids, rules } = state;
  if (rules.mode === "spades") {
    state.turn = after(state.turn);
    if (bids.every((b) => b !== null)) state.step = "play";
    return;
  }
  const best = Math.max(...bids.map((b) => b ?? PASS));
  const inPlay = bids.flatMap((b, seat) => (b === PASS ? [] : [seat]));
  if (inPlay.length === 0) {
    // Herkes geçti: ihale ilk konuşana en düşüğün bir eksiğiyle kalır.
    award(state, after(state.dealer), rules.minBid - 1);
    return;
  }
  if (best > PASS && (inPlay.length === 1 || best === 13)) {
    award(state, bids.indexOf(best), best);
    return;
  }
  do state.turn = after(state.turn);
  while (bids[state.turn] === PASS);
}

function award(state: BatakState, seat: number, contract: number): void {
  state.declarer = seat;
  state.contract = contract;
  state.turn = seat;
  state.step = "trump";
  emit(state, "contract", seat, contract);
}

function scoreRound(state: BatakState): void {
  const { rules, tricks, declarer, contract } = state;
  const deltas = zeros();
  const notes: RoundNote[] = [];
  let winner: number | null;
  if (rules.mode === "spades") {
    tricks.forEach((n, seat) => {
      const bid = state.bids[seat]!;
      deltas[seat] = n >= bid ? bid : -bid;
      notes.push({ code: n >= bid ? "kept" : "missed", seat, n: bid });
    });
    const best = leaders(deltas);
    winner = best.length === 1 ? best[0]! : null;
  } else {
    const teams = teamsOf(rules);
    const made = sideTricks(state, declarer!) >= contract!;
    notes.push({ code: made ? "made" : "failed", seat: declarer!, n: contract! });
    for (let seat = 0; seat < PLAYERS; seat++) {
      const mine = sideTricks(state, seat);
      // Eşlide tutan takım aldığı bütün elleri yazar; teklide yalnız sözünü.
      if (teams[seat] === teams[declarer!]) deltas[seat] = !made ? -contract! : isTeamGame(rules) ? mine : contract!;
      else if (mine === 0 && rules.zeroPenalty) {
        deltas[seat] = -contract!;
        notes.push({ code: "zero", seat, n: contract! });
      } else deltas[seat] = mine;
    }
    winner = made ? declarer : null;
  }
  state.scores = state.scores.map((s, seat) => s + deltas[seat]!);
  state.result = { deltas, winner, notes };
  state.phase = state.round + 1 >= rules.rounds ? "over" : "roundOver";
  if (state.phase === "over") state.winners = leaders(state.scores);
  emit(state, "finish", winner ?? -1);
}

function apply(input: BatakState, seat: number, move: BatakMove): BatakState {
  if (input.phase !== "play" || playerFor(input, input.turn) !== seat) throw new IllegalMove("turn");
  if (move.type !== input.step) throw new IllegalMove("step");
  const state = clone(input);
  switch (move.type) {
    case "bid": {
      const lowest = lowestBid(state);
      if (move.bid === PASS ? state.rules.mode === "spades" : lowest === null || move.bid < lowest) throw new IllegalMove("bid");
      state.bids[seat] = move.bid;
      emit(state, move.bid === PASS ? "pass" : "bid", seat, move.bid);
      advanceAuction(state);
      return state;
    }
    case "trump":
      state.trump = move.suit;
      state.step = "play";
      emit(state, "trump", seat, move.suit);
      if (openSeatOf(state) !== null) emit(state, "handOpen", openSeatOf(state)!);
      return state;
    case "play": {
      // Sıra açık eldeyse kartı ihaleci seçer ama kart o koltuktan çıkar.
      const from = state.turn;
      const hand = state.hands[from]!;
      const allowed = legalCards(hand, { trick: state.trick, trump: state.trump, broken: state.broken, rules: trickRules(state.rules) });
      if (!allowed.includes(move.card)) throw new IllegalMove("card");
      hand.splice(hand.indexOf(move.card), 1);
      state.trick.push({ seat: from, card: move.card });
      if (suitOf(move.card) === state.trump) state.broken = true;
      emit(state, "play", from, move.card);
      if (state.trick.length < PLAYERS) {
        state.turn = after(from);
        return state;
      }
      const winner = winnerOf(state.trick, state.trump);
      state.history.push({ plays: state.trick, winner });
      state.trick = [];
      state.tricks[winner]!++;
      state.turn = winner;
      emit(state, "trick", winner);
      announceContract(input, state, hand.length);
      if (hand.length === 0) scoreRound(state);
      return state;
    }
  }
}

/**
 * İhalecinin (eşlide takımının) sözü tuttuğu ya da artık tutamayacağı an bir kez duyurulur; `left`: kalan el.
 * Koz maçada ihaleci yok, duyuru da yok.
 */
function announceContract(before: BatakState, state: BatakState, left: number): void {
  const { declarer, contract } = state;
  if (declarer === null || contract === null) return;
  const [had, has] = [sideTricks(before, declarer), sideTricks(state, declarer)];
  if (had < contract && has >= contract) emit(state, "kept", declarer, contract);
  else if (had + left + 1 >= contract && has + left < contract) emit(state, "sunk", declarer, contract);
}

function viewFor(state: BatakState, seat: number): BatakView {
  const openSeat = openSeatOf(state);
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
    hand: sortHand(state.hands[seat]!, state.trump),
    handCounts: state.hands.map((h) => h.length),
    bids: state.bids,
    declarer: state.declarer,
    contract: state.contract,
    trump: state.trump,
    broken: state.broken,
    trick: state.trick,
    history: state.history,
    tricks: state.tricks,
    openSeat,
    openHand: openSeat === null ? [] : sortHand(state.hands[openSeat]!, state.trump),
  };
}

export const batakGame: GameModule<BatakState, BatakView, BatakMove, BatakRules> = {
  id: "batak",
  seats: [PLAYERS],
  fields: BATAK_FIELDS,
  partnered: (rules) => isTeamGame(rules),
  create,
  acting: (state) => (state.phase === "play" ? [playerFor(state, state.turn)] : []),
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
  parseMove: parseBatakMove,
  decide: decideBatak,
};
