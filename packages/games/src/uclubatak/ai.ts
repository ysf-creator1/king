/**
 * Gömmeli Batak yapay zekâsı: yalnız görüşe bakar.
 * - Kolay: elini kabaca sayar, ihaleye bazen fazla girer; çoğu kartı rastgele atar.
 * - Orta: el sayımına göre ihale ve gömme; kartı basit oyuncu gibi atar.
 * - Zor: dibi ve rakip elleri defalarca dağıtır, gömüp eli sonuna kadar oynatır; söz, koz, gömme ve kart buna göre.
 */
import { pickRandom, type Level } from "../core.js";
import { SUITS, rankOf, suitOf, type CardId, type Suit } from "../cards/tricks.js";
import { bestCard, dealUnknown, playout, policyCard, toHand, type SimTable } from "../cards/sim.js";
import { DIP_SIZE, UCLU_BATAK_HAND, UCLU_BATAK_PASS, UCLU_BATAK_TRICKS, ucluBatakLowest, ucluBatakPlayable, type UcluBatakMove, type UcluBatakView } from "./view.js";

const inSuit = (hand: readonly CardId[], suit: Suit) => hand.filter((c) => suitOf(c) === suit);

/** Bu kozla alınması beklenen el (16 kart, iki rakip): uzun koz ve büyükler. */
export function countUcluTricks(hand: readonly CardId[], trump: Suit): number {
  const trumps = inSuit(hand, trump).length;
  let total = 0;
  for (const suit of SUITS) {
    const ranks = inSuit(hand, suit).map(rankOf);
    const has = (r: number) => ranks.includes(r as never);
    if (suit === trump) total += (has(14) ? 1 : 0) + (has(13) ? 0.9 : 0) + (has(12) ? 0.7 : 0) + (has(11) ? 0.45 : 0) + Math.max(0, ranks.length - 3) * 0.85;
    else {
      total += (has(14) ? 0.9 : 0) + (has(13) && ranks.length >= 2 ? 0.65 : 0) + (has(12) && ranks.length >= 3 ? 0.3 : 0);
      // Kısa renk gömülüp boşaltılır: çakacak koz varsa el getirir.
      if (trumps >= 5 && ranks.length <= 2) total += 0.6;
    }
  }
  return total;
}

const byStrength = (hand: readonly CardId[]) => SUITS.map((suit) => ({ suit, tricks: countUcluTricks(hand, suit) })).sort((a, b) => b.tricks - a.tricks);
/** Dipten gelen dört kartın ve gömmenin ortalama katkısı. */
const DIP_WORTH = 2.4;

/** Gömülecekler: kozu ve büyükleri tutar, kısa renkleri boşaltır. */
export function chooseBury(hand: readonly CardId[], trump: Suit | null): CardId[] {
  const left = [...hand];
  const out: CardId[] = [];
  while (out.length < DIP_SIZE) {
    const keep = (card: CardId) => {
      const rank = rankOf(card);
      if (suitOf(card) === trump) return 100 + rank;
      const n = inSuit(left, suitOf(card)).length;
      return rank + (rank === 14 ? 30 : rank === 13 && n >= 2 ? 14 : rank === 12 && n >= 3 ? 6 : 0) + n * 1.5;
    };
    const card = left.reduce((a, b) => (keep(b) < keep(a) ? b : a));
    left.splice(left.indexOf(card), 1);
    out.push(card);
  }
  return out;
}

function tableOf(view: UcluBatakView): SimTable {
  return {
    me: view.me,
    players: view.players,
    hand: view.hand,
    handCounts: view.handCounts,
    trick: view.trick,
    history: view.history,
    trump: view.trump,
    broken: view.broken,
    turn: view.me,
    tricks: view.tricks,
    rules: UCLU_BATAK_TRICKS,
    declarer: view.declarer,
    gone: view.buried,
  };
}

/** İhaleyi bu kozla alırsam kaç el alırım (0..16 olasılık). `buried` verilirse dip çoktan elimdedir. */
function trickOdds(view: UcluBatakView, trump: Suit, samples: number, random: () => number, buried?: readonly CardId[]): number[] {
  const table: SimTable = {
    ...tableOf(view),
    hand: buried ? view.hand.filter((c) => !buried.includes(c)) : view.hand,
    gone: buried ?? [],
    handCounts: Array.from({ length: view.players }, () => UCLU_BATAK_HAND),
    trump,
    declarer: view.me,
  };
  const odds = Array.from({ length: UCLU_BATAK_HAND + 1 }, () => 0);
  const blind = !view.rules.open;
  const early = blind ? chooseBury(view.hand, trump) : [];
  for (let i = 0; i < samples; i++) {
    const dealt = dealUnknown(table, random);
    if (!buried) {
      // Son "koltuk" diptir: ele al, dört kart göm.
      const dip = dealt[view.players]!.flatMap((mask, s) => Array.from({ length: 13 }, (_, r) => r).flatMap((r) => (mask & (1 << r) ? [`${SUITS[s]!}${r + 2}` as CardId] : [])));
      const all = [...view.hand, ...dip];
      const out = blind ? early : chooseBury(all, trump);
      dealt[view.me] = toHand(all.filter((c) => !out.includes(c)));
    }
    odds[playout(table, dealt, null)[view.me]!]! += 1 / samples;
  }
  return odds;
}

const atLeast = (odds: readonly number[], n: number) => odds.slice(n).reduce((a, b) => a + b, 0);

function bidFor(view: UcluBatakView, level: Level, random: () => number): number {
  const lowest = ucluBatakLowest(view);
  if (lowest === null) return UCLU_BATAK_PASS;
  const [first, second] = byStrength(view.hand);
  const guess = first!.tricks + DIP_WORTH;
  if (level === "easy") return guess + (random() - 0.4) * 3 >= lowest ? lowest : UCLU_BATAK_PASS;
  if (level === "medium" || guess < lowest - 3) return guess - 0.2 >= lowest ? lowest : UCLU_BATAK_PASS;
  const odds = [first!, second!].map(({ suit }) => trickOdds(view, suit, 400, random));
  const chanceAt = (n: number) => Math.max(...odds.map((o) => atLeast(o, n)));
  if (chanceAt(lowest) < 0.62) return UCLU_BATAK_PASS;
  // Güçlü elde ara sıra atlayarak söyler: rakip ihaleyi ucuza kapamaz.
  let safe = lowest;
  while (safe < UCLU_BATAK_HAND && chanceAt(safe + 1) >= 0.72) safe++;
  return safe > lowest && random() < 0.4 ? lowest + 1 + Math.floor(random() * (safe - lowest)) : lowest;
}

/** Zor: olağan gömmenin yanında bir rengi bütün bütün boşaltmayı da dener. */
function buryFor(view: UcluBatakView, random: () => number): CardId[] {
  const trump = view.trump!;
  const usual = chooseBury(view.hand, trump);
  if (!view.rules.open) return usual;
  const options = [usual];
  for (const suit of SUITS) {
    const cards = inSuit(view.hand, suit);
    if (suit === trump || cards.length === 0 || cards.length > DIP_SIZE || cards.some((c) => rankOf(c) === 14)) continue;
    const rest = chooseBury(
      view.hand.filter((c) => !cards.includes(c)),
      trump,
    );
    options.push([...cards, ...rest].slice(0, DIP_SIZE));
  }
  const worth = options.map((cards) => {
    const odds = trickOdds(view, trump, 300, random, cards);
    return atLeast(odds, view.contract!) + 0.01 * odds.reduce((sum, p, n) => sum + p * n, 0);
  });
  return options[worth.indexOf(Math.max(...worth))]!;
}

function playFor(view: UcluBatakView, legal: readonly CardId[], random: () => number): CardId {
  const { me, declarer, contract } = view;
  const points = (n: number, seat: number) => (seat === declarer ? (n >= contract! ? contract! : -contract!) : n === 0 ? -contract! : n);
  // Benim puanım eksi rakiplerin ortalaması; fazladan el sözü güvenceye alır.
  const worth = (tricks: readonly number[]) => tricks.reduce((sum, n, seat) => sum + points(n, seat) * (seat === me ? 1 : -0.5), 0) + 0.03 * tricks[me]!;
  const left = view.hand.length;
  return bestCard(tableOf(view), legal, worth, left > 12 ? 260 : left > 6 ? 400 : 600, random);
}

export function decideUcluBatak(view: UcluBatakView, level: Level, random: () => number): UcluBatakMove {
  switch (view.step) {
    case "bid":
      return { type: "bid", bid: bidFor(view, level, random) };
    case "trump": {
      const ranked = byStrength(view.hand);
      if (level !== "hard") return { type: "trump", suit: ranked[0]!.suit };
      const tried = ranked.slice(0, 2).map(({ suit }) => ({ suit, chance: atLeast(trickOdds(view, suit, 400, random), view.contract!) }));
      return { type: "trump", suit: tried.reduce((a, b) => (b.chance > a.chance ? b : a)).suit };
    }
    case "take":
      return { type: "take" };
    case "bury":
      return { type: "bury", cards: level === "hard" ? buryFor(view, random) : chooseBury(view.hand, view.trump) };
    case "play": {
      const legal = ucluBatakPlayable(view);
      if (level === "easy" && random() < 0.55) return { type: "play", card: pickRandom(legal, random) };
      return { type: "play", card: level === "hard" ? playFor(view, legal, random) : policyCard(tableOf(view)) };
    }
  }
}
