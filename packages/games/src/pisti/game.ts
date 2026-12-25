/** Pişti motoru: 2 ya da 4 (eşli ya da tekli) kişi, 52 kart, 151'e kadar (docs/kurallar/pisti.md). */
import { ALL_CARD_IDS, type CardId } from "@king/engine";
import { IllegalMove, clone, emit, leaders, randomInt, shuffled, type GameEvent, type GameModule, type Phase, type RoundNote, type RoundResult } from "../core.js";
import { decidePisti } from "./ai.js";
import { JACK, PISTI_FIELDS, captures, cardPoints, parsePistiMove, pistiPartners, rankOf, teamOf, type LastPlay, type PistiMove, type PistiRules, type PistiView } from "./view.js";

export interface PistiState {
  readonly rules: PistiRules;
  readonly players: number;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  dealer: number;
  turn: number;
  deck: CardId[];
  hands: CardId[][];
  pile: CardId[];
  /** Yerdeki kartlardan kaçı kapalı (ilk dağıtımın alttaki üçü). */
  hidden: number;
  taken: CardId[][];
  pistis: number[][];
  lastCapturer: number | null;
  seen: CardId[];
  lastPlay: LastPlay | null;
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

const HAND = 4;

function dealHands(state: PistiState): void {
  state.hands = state.hands.map((h) => [...h, ...state.deck.splice(0, HAND)]);
}

function deal(state: PistiState): void {
  state.deck = shuffled(state, ALL_CARD_IDS);
  // Yere dört kart: üçü kapalı, üstteki açık. Açık kart vale çıkarsa altına sokulur.
  state.pile = state.deck.splice(0, 4);
  while (rankOf(state.pile[3]!) === JACK) {
    state.deck.push(state.pile.pop()!);
    state.pile.push(state.deck.shift()!);
  }
  state.hidden = 3;
  state.hands = Array.from({ length: state.players }, () => []);
  dealHands(state);
  state.taken = Array.from({ length: state.players }, () => []);
  state.pistis = Array.from({ length: state.players }, () => []);
  state.lastCapturer = null;
  state.seen = [state.pile[3]!];
  state.lastPlay = null;
  state.turn = (state.dealer + 1) % state.players;
  state.result = null;
  state.phase = "play";
  emit(state, "deal", state.dealer);
}

function create(rules: PistiRules, players: number, seed: number): PistiState {
  const state: PistiState = {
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
    pile: [],
    hidden: 0,
    taken: [],
    pistis: [],
    lastCapturer: null,
    seen: [],
    lastPlay: null,
    result: null,
    winners: null,
    events: [],
    eventId: 0,
  };
  state.dealer = randomInt(state, players);
  deal(state);
  return state;
}

/** El sonu: kart puanları, çoğunluk (3), piştiler. Eşli oyunda takımın toplamı iki eşe de yazılır. */
function scoreRound(state: PistiState): void {
  const partners = pistiPartners(state.rules, state.players);
  const teams = [...new Set(Array.from({ length: state.players }, (_, s) => teamOf(s, partners)))];
  const cards = (team: number) => state.taken.flatMap((t, s) => (teamOf(s, partners) === team ? t : []));
  const counts = teams.map((team) => cards(team).length);
  const most = Math.max(...counts);
  const notes: RoundNote[] = [];
  const teamPoints = teams.map((team, i) => {
    const pisti = state.pistis.reduce((sum, list, s) => sum + (teamOf(s, partners) === team ? list.reduce((a, b) => a + b, 0) : 0), 0);
    const points = cards(team).reduce((sum, c) => sum + cardPoints(c), 0);
    const majority = counts[i] === most && counts.filter((c) => c === most).length === 1 ? 3 : 0;
    // Eşlide takım ("Ayşe tarafı"), öbürlerinde oyuncunun kendisi yazılır.
    const code = (name: string) => (partners ? name : `${name}Own`);
    notes.push({ code: code("points"), seat: team, n: points + majority + pisti });
    if (majority > 0) notes.push({ code: code("majority"), seat: team, n: counts[i]! });
    if (pisti > 0) notes.push({ code: code("pisti"), seat: team, n: pisti });
    return points + majority + pisti;
  });
  const deltas = Array.from({ length: state.players }, (_, s) => teamPoints[teams.indexOf(teamOf(s, partners))]!);
  state.scores = state.scores.map((v, s) => v + deltas[s]!);
  const best = leaders(deltas);
  state.result = { deltas, winner: best.length === 1 ? best[0]! : null, notes };
  state.phase = state.scores.some((v) => v >= state.rules.target) && leaders(state.scores).length < state.players ? "over" : "roundOver";
  if (state.phase === "over") state.winners = leaders(state.scores);
  emit(state, "finish", state.result.winner ?? -1);
}

function apply(input: PistiState, seat: number, move: PistiMove): PistiState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  const state = clone(input);
  const hand = state.hands[seat]!;
  const at = hand.indexOf(move.card);
  if (at === -1) throw new IllegalMove("card");
  hand.splice(at, 1);
  const top = state.pile.at(-1) ?? null;
  const lastOfRound = state.deck.length === 0 && state.hands.every((h) => h.length === 0);
  state.seen.push(move.card);
  if (captures(move.card, top)) {
    // Tek karta aynısı ya da valeye vale: pişti. Elin son kartı pişti sayılmaz.
    const single = state.pile.length === 1 && state.hidden === 0;
    const pisti = single && !lastOfRound && rankOf(move.card) === rankOf(top!) ? (rankOf(move.card) === JACK ? 20 : 10) : 0;
    state.taken[seat]!.push(...state.pile, move.card);
    if (pisti > 0) state.pistis[seat]!.push(pisti);
    state.lastPlay = { seat, card: move.card, on: top, captured: true, pisti };
    state.pile = [];
    state.hidden = 0;
    state.lastCapturer = seat;
    emit(state, pisti > 0 ? "pisti" : "capture", seat, pisti || move.card);
  } else {
    state.pile.push(move.card);
    state.lastPlay = { seat, card: move.card, on: top, captured: false, pisti: 0 };
    emit(state, "play", seat, move.card);
  }
  state.turn = (seat + 1) % state.players;
  if (state.hands.every((h) => h.length === 0)) {
    if (state.deck.length > 0) dealHands(state);
    else {
      // Yerde kalanlar son alana.
      if (state.lastCapturer !== null) state.taken[state.lastCapturer]!.push(...state.pile);
      state.pile = [];
      scoreRound(state);
    }
  }
  return state;
}

function viewFor(state: PistiState, seat: number): PistiView {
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
    deckCount: state.deck.length,
    pile: state.pile.map((c, i) => (i < state.hidden ? null : c)),
    takenCounts: state.taken.map((t) => t.length),
    pistis: state.pistis,
    seen: state.seen,
    lastPlay: state.lastPlay,
    partners: pistiPartners(state.rules, state.players),
  };
}

export const pistiGame: GameModule<PistiState, PistiView, PistiMove, PistiRules> = {
  id: "pisti",
  seats: [2, 4],
  fields: PISTI_FIELDS,
  partnered: pistiPartners,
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
  // Alış yerde görünsün; elin son kartından sonra yeni dört kart ekranda biraz sonra dağıtılır (PistiBoard), masa da onu bekler.
  holds: (before, after) => {
    const captured = after.lastPlay?.captured === true && after.pile.length === 0;
    const redealt = after.phase === "play" && after.deck.length < before.deck.length;
    return redealt ? (captured ? 2.6 : 1.8) : captured;
  },
  viewFor,
  parseMove: parsePistiMove,
  decide: decidePisti,
};
