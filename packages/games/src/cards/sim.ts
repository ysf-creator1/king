/**
 * El almalı oyunların yapay zekâsı için hızlı benzetim. Görülmeyen kartlar, görünen boş renklere
 * uyarak rastgele dağıtılır; kalan el basit bir oyuncuyla sonuna kadar oynanır.
 * Kart: renk (0–3) ve değer biti (0–12); el: renk başına 13 bitlik maske.
 */
import { SUITS, rankOf, suitOf, type CardId, type Suit } from "@king/engine";
import type { DoneTrick, Play, TrickRules } from "./tricks.js";
import { shownVoids } from "./tricks.js";

type Hand = number[];

const high = (mask: number) => 31 - Math.clz32(mask);
const lowBit = (mask: number) => mask & -mask;
const above = (rank: number) => 0x1fff & ~((1 << (rank + 1)) - 1);
const suitIndex = (card: CardId) => SUITS.indexOf(suitOf(card));
const bit = (card: CardId) => 1 << (rankOf(card) - 2);

export function toHand(cards: readonly CardId[]): Hand {
  const hand = [0, 0, 0, 0];
  for (const c of cards) hand[suitIndex(c)]! |= bit(c);
  return hand;
}

export interface SimRules extends TrickRules {
  readonly trump: number;
  /** Takım numarası; tekli oyunda koltuğun kendisi. */
  readonly team: readonly number[];
  /** Bu kadar el alan artık almaktan kaçar (koz maçada fazla el batırır). */
  readonly enough?: readonly number[];
}

interface SimState {
  readonly hands: Hand[];
  broken: boolean;
  /** Kimsenin elinden çıkmamış bütün kartlar (en büyük kalanı bilmek için). */
  readonly left: Hand;
  led: number;
  bestSuit: number;
  bestRank: number;
  bestSeat: number;
  count: number;
  turn: number;
  readonly tricks: number[];
}

/** Yasal kartlar, renk maskeleri olarak `out`a yazılır. */
function legal(s: SimState, r: SimRules, hand: Hand, out: Hand): void {
  const { trump } = r;
  out[0] = hand[0]!;
  out[1] = hand[1]!;
  out[2] = hand[2]!;
  out[3] = hand[3]!;
  if (s.count === 0) {
    if (r.trumpBreak && !s.broken && trump >= 0) {
      const own = out[trump]!;
      out[trump] = 0;
      if ((out[0]! | out[1]! | out[2]! | out[3]!) === 0) out[trump] = own;
    }
    return;
  }
  const follow = hand[s.led]!;
  if (follow !== 0) {
    out[0] = out[1] = out[2] = out[3] = 0;
    const over = r.mustBeat && s.bestSuit === s.led ? follow & above(s.bestRank) : 0;
    out[s.led] = over === 0 ? follow : over;
    return;
  }
  if (trump < 0 || hand[trump] === 0) return;
  const over = r.mustBeat && s.bestSuit === trump ? hand[trump]! & above(s.bestRank) : 0;
  const trumps = over === 0 ? hand[trump]! : over;
  if (r.mustRuff) out[0] = out[1] = out[2] = out[3] = 0;
  out[trump] = trumps;
}

const wins = (s: SimState, trump: number, suit: number, rank: number) => (suit === s.bestSuit ? rank > s.bestRank : suit === trump);

const options: Hand = [0, 0, 0, 0];

/** Eli almamaya çalışan: geçmeyen en büyüğünü atar, mecbursa en ucuzuyla alır; en küçükle açar. */
function dodge(s: SimState, trump: number): number {
  let pick = -1;
  let score = -Infinity;
  for (let suit = 0; suit < 4; suit++) {
    for (let own = options[suit]!; own !== 0; own &= own - 1) {
      const rank = high(lowBit(own));
      const strength = rank + (suit === trump ? 13 : 0);
      const v = s.count > 0 && !wins(s, trump, suit, rank) ? 100 + strength : -strength;
      if (v > score) {
        score = v;
        pick = suit * 16 + rank;
      }
    }
  }
  return pick;
}

/** Basit oyuncu: alabildiğini ucuza alır, alamıyorsa en küçüğünü atar. Dönüş: renk * 16 + değer. */
function policy(s: SimState, r: SimRules, players: number): number {
  const hand = s.hands[s.turn]!;
  legal(s, r, hand, options);
  const { trump } = r;
  if (r.enough !== undefined && s.tricks[s.turn]! >= r.enough[s.turn]!) return dodge(s, trump);
  if (s.count === 0) {
    // Kalanların en büyüğü elimdeyse onunla aç; önce koz dışı.
    let longest = -1;
    for (let suit = 0; suit < 4; suit++) {
      const own = options[suit]!;
      if (own === 0) continue;
      if (suit !== trump && high(own) === high(s.left[suit]!) && popcount(s.left[suit]! & ~own) >= players - 2) return suit * 16 + high(own);
      if (suit !== trump && (longest === -1 || popcount(own) > popcount(options[longest]!))) longest = suit;
    }
    if (trump >= 0 && options[trump] !== 0 && high(options[trump]!) === high(s.left[trump]!)) return trump * 16 + high(options[trump]!);
    const suit = longest === -1 ? trump : longest;
    return suit * 16 + high(lowBit(options[suit]!));
  }
  const partnerWins = s.bestSeat !== s.turn && r.team[s.bestSeat] === r.team[s.turn];
  const last = s.count === players - 1;
  // Alabilen en ucuz kart; son değilsem en büyük kalan kart elimdeyse onu oyna.
  if (!partnerWins || !last) {
    for (const suit of s.led === trump ? [trump] : [s.led, trump]) {
      if (suit < 0) continue;
      const own = options[suit]!;
      if (own === 0) continue;
      const over = suit === s.bestSuit ? own & above(s.bestRank) : suit === trump ? own : 0;
      if (over === 0) continue;
      if (!last && suit === s.led && high(over) === high(s.left[suit]!) && !partnerWins) return suit * 16 + high(over);
      if (!partnerWins || high(over) === high(s.left[suit]!)) return suit * 16 + high(lowBit(over));
    }
  }
  let pick = -1;
  for (let suit = 0; suit < 4; suit++) {
    const own = options[suit]!;
    if (own === 0) continue;
    const rank = high(lowBit(own));
    const cost = rank + (suit === trump ? 20 : 0);
    if (pick === -1 || cost < (pick % 16) + (Math.floor(pick / 16) === trump ? 20 : 0)) pick = suit * 16 + rank;
  }
  return pick;
}

function popcount(v: number): number {
  let x = v - ((v >> 1) & 0x5555);
  x = (x & 0x3333) + ((x >> 2) & 0x3333);
  x = (x + (x >> 4)) & 0x0f0f;
  return (x + (x >> 8)) & 0x1f;
}

function put(s: SimState, r: SimRules, players: number, suit: number, rank: number): void {
  const b = 1 << rank;
  s.hands[s.turn]![suit]! &= ~b;
  s.left[suit]! &= ~b;
  if (s.count === 0) {
    s.led = suit;
    s.bestSuit = suit;
    s.bestRank = rank;
    s.bestSeat = s.turn;
  } else if (wins(s, r.trump, suit, rank)) {
    s.bestSuit = suit;
    s.bestRank = rank;
    s.bestSeat = s.turn;
  }
  if (suit === r.trump) s.broken = true;
  s.count++;
  if (s.count === players) {
    s.tricks[s.bestSeat]!++;
    s.turn = s.bestSeat;
    s.count = 0;
  } else s.turn = (s.turn + 1) % players;
}

/** Benzetimin başladığı masa: görüşten kurulur, gizli bilgi içermez. */
export interface SimTable {
  readonly me: number;
  readonly players: number;
  readonly hand: readonly CardId[];
  readonly handCounts: readonly number[];
  readonly trick: readonly Play[];
  readonly history: readonly DoneTrick[];
  readonly trump: Suit | null;
  readonly broken: boolean;
  readonly turn: number;
  readonly tricks: readonly number[];
  readonly rules: TrickRules;
  readonly team?: readonly number[];
  readonly enough?: readonly number[];
  /** Kozu seçen: elinde koz olması daha olası. */
  readonly declarer?: number | null;
  /** Elimde olmayan ama oyunda da olmadığını bildiğim kartlar (gömdüklerim). */
  readonly gone?: readonly CardId[];
}

interface Unknowns {
  readonly cards: readonly number[];
  readonly allowed: (readonly number[])[];
}

/** Görülmeyen kartları dağıtır. Son "koltuk" oyun dışı kalanlardır (gömülen, ortada kalan). */
export function dealUnknown(table: SimTable, random: () => number): Hand[] {
  const { players, me } = table;
  const { cards, allowed } = unknowns(table);
  const trump = table.trump === null ? -1 : SUITS.indexOf(table.trump);
  for (let attempt = 0; ; attempt++) {
    const hands: Hand[] = Array.from({ length: players + 1 }, (_, i) => (i === me ? toHand(table.hand) : [0, 0, 0, 0]));
    const need = table.handCounts.map((n, i) => (i === me ? 0 : n));
    need.push(cards.length - need.reduce((a, b) => a + b, 0));
    const order = cards.map((card) => ({ card, key: random() + allowed[Math.floor(card / 16)]!.length * (attempt < 20 ? 2 : 0) })).sort((a, b) => a.key - b.key);
    let ok = true;
    for (const { card } of order) {
      const suit = Math.floor(card / 16);
      // Uymayan dağıtım çok denendi: boş renkler bırakılır (kayıttan ya da kural farkından gelen tutarsızlık).
      const seats = attempt < 20 ? allowed[suit]! : need.map((_, i) => i);
      let total = 0;
      for (const seat of seats) total += weight(seat);
      if (total === 0) {
        ok = false;
        break;
      }
      let at = random() * total;
      let chosen = -1;
      for (const seat of seats) {
        const w = weight(seat);
        if (w === 0) continue;
        chosen = seat;
        at -= w;
        if (at < 0) break;
      }
      hands[chosen]![suit]! |= 1 << card % 16;
      need[chosen]!--;

      function weight(seat: number): number {
        const n = need[seat]!;
        return n > 0 && suit === trump && seat === table.declarer ? n * 2.2 : n;
      }
    }
    if (ok) return hands;
  }
}

const cache = new WeakMap<SimTable, Unknowns>();
function unknowns(table: SimTable): Unknowns {
  const known = cache.get(table);
  if (known) return known;
  const seen = toHand([...table.hand, ...(table.gone ?? []), ...table.trick.map((p) => p.card), ...table.history.flatMap((t) => t.plays.map((p) => p.card))]);
  const cards: number[] = [];
  for (let suit = 0; suit < 4; suit++) for (let rank = 0; rank < 13; rank++) if ((seen[suit]! & (1 << rank)) === 0) cards.push(suit * 16 + rank);
  const voids = shownVoids(table.players, table.history, table.trick);
  const allowed = SUITS.map((suit) => [...Array.from({ length: table.players }, (_, i) => i).filter((i) => i !== table.me && !voids[i]!.includes(suit)), table.players]);
  const result = { cards, allowed };
  cache.set(table, result);
  return result;
}

function start(table: SimTable, dealt: readonly Hand[]): SimState {
  const hands = dealt.slice(0, table.players).map((h) => [...h]);
  const left = [0, 0, 0, 0];
  for (const h of hands) for (let i = 0; i < 4; i++) left[i]! |= h[i]!;
  const s: SimState = { hands, broken: table.broken, left, led: 0, bestSuit: 0, bestRank: 0, bestSeat: 0, count: 0, turn: table.turn, tricks: [...table.tricks] };
  const trump = table.trump === null ? -1 : SUITS.indexOf(table.trump);
  for (const p of table.trick) {
    const suit = suitIndex(p.card);
    const rank = rankOf(p.card) - 2;
    if (s.count === 0) s.led = suit;
    if (s.count === 0 || wins(s, trump, suit, rank)) {
      s.bestSuit = suit;
      s.bestRank = rank;
      s.bestSeat = p.seat;
    }
    s.count++;
  }
  return s;
}

export function simRules(table: SimTable): SimRules {
  return { ...table.rules, trump: table.trump === null ? -1 : SUITS.indexOf(table.trump), team: table.team ?? Array.from({ length: table.players }, (_, i) => i), ...(table.enough ? { enough: table.enough } : {}) };
}

/** `first` oynandıktan sonra el biter; kim kaç el aldı. */
export function playout(table: SimTable, dealt: readonly Hand[], first: CardId | null): readonly number[] {
  const r = simRules(table);
  const s = start(table, dealt);
  if (first !== null) put(s, r, table.players, suitIndex(first), rankOf(first) - 2);
  while (s.count > 0 || (s.hands[s.turn]![0]! | s.hands[s.turn]![1]! | s.hands[s.turn]![2]! | s.hands[s.turn]![3]!) !== 0) {
    const pick = policy(s, r, table.players);
    put(s, r, table.players, Math.floor(pick / 16), pick % 16);
  }
  return s.tricks;
}

/** Basit oyuncunun bu masada atacağı kart (Orta seviye). */
export function policyCard(table: SimTable): CardId {
  // Görünmeyen kartlar "hâlâ dışarıda": en büyük kalan bilgisi yalnız görünenlerden çıkar.
  const s = start(
    table,
    Array.from({ length: table.players }, (_, i) => (i === table.me ? toHand(table.hand) : [0, 0, 0, 0])),
  );
  for (const card of unknowns(table).cards) s.left[Math.floor(card / 16)]! |= 1 << card % 16;
  const pick = policy(s, simRules(table), table.players);
  return `${SUITS[Math.floor(pick / 16)]!}${(pick % 16) + 2}` as CardId;
}

/** Her yasal kart aynı dağıtımlarda denenir; ortalama yararı en yüksek olan seçilir. */
export function bestCard(table: SimTable, legalCards: readonly CardId[], utility: (tricks: readonly number[]) => number, samples: number, random: () => number): CardId {
  if (legalCards.length === 1) return legalCards[0]!;
  const totals = legalCards.map(() => 0);
  for (let i = 0; i < samples; i++) {
    const dealt = dealUnknown(table, random);
    legalCards.forEach((card, at) => (totals[at]! += utility(playout(table, dealt, card))));
  }
  return legalCards[totals.indexOf(Math.max(...totals))]!;
}
