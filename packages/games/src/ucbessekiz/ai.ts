/**
 * 3-5-8 yapay zekâsı: yalnız görüşe bakar.
 * - Kolay: kozu en uzun renkten seçer, kabaca gömer, çoğu zaman rastgele oynar.
 * - Orta: kozu ve gömmeyi elin gücüne göre seçer; kartı basit oyuncu gibi atar.
 * - Zor: görülmeyen kartları defalarca dağıtıp eli sonuna kadar oynatır, en çok eli getiren kartı atar.
 */
import { pickRandom, type Level } from "../core.js";
import { SUITS, rankOf, suitOf, type CardId, type Suit } from "../cards/tricks.js";
import { bestCard, policyCard, type SimTable } from "../cards/sim.js";
import { TRICK_RULES, playableCards, type UcBesSekizMove, type UcBesSekizView } from "./view.js";

const count = (hand: readonly CardId[], suit: Suit) => hand.filter((c) => suitOf(c) === suit).length;

/** Koz için renk gücü: uzunluk ve büyük kartlar. */
function trumpScore(hand: readonly CardId[], suit: Suit): number {
  return hand.filter((c) => suitOf(c) === suit).reduce((sum, c) => sum + 1 + Math.max(0, rankOf(c) - 9) * 0.35, 0);
}

export function chooseTrump(hand: readonly CardId[]): Suit {
  return SUITS.reduce((a, b) => (trumpScore(hand, b) > trumpScore(hand, a) ? b : a));
}

/** Gömülecek kart: kozu ve büyükleri tutar, kısa renkleri boşaltmaya çalışır. */
export function chooseDiscard(hand: readonly CardId[], trump: Suit | null): CardId {
  const keep = (card: CardId) => {
    const rank = rankOf(card);
    if (suitOf(card) === trump) return 100 + rank;
    const n = count(hand, suitOf(card));
    const honour = rank === 14 ? 30 : rank === 13 && n >= 2 ? 14 : rank === 12 && n >= 3 ? 6 : 0;
    return rank + honour + n * 1.5;
  };
  return hand.reduce((a, b) => (keep(b) < keep(a) ? b : a));
}

/** Değişimde verilecek kart: karşılığında büyük kart gelebilecek, elimde zayıf olan rengin küçüğü. */
export function chooseGive(hand: readonly CardId[]): CardId {
  const weakness = (suit: Suit) => Math.max(0, ...hand.filter((c) => suitOf(c) === suit).map(rankOf));
  const suits = SUITS.filter((s) => count(hand, s) > 0);
  const suit = suits.reduce((a, b) => (weakness(b) < weakness(a) ? b : a));
  return hand.filter((c) => suitOf(c) === suit).reduce((a, b) => (rankOf(b) < rankOf(a) ? b : a));
}

function tableOf(view: UcBesSekizView): SimTable {
  return {
    me: view.me,
    players: view.players,
    hand: view.hand,
    handCounts: view.handCounts,
    trick: view.trick,
    history: view.history,
    trump: view.trump,
    broken: true,
    turn: view.me,
    tricks: view.tricks,
    rules: TRICK_RULES,
    declarer: view.dealer,
    gone: view.buried,
  };
}

export function decideUcBesSekiz(view: UcBesSekizView, level: Level, random: () => number): UcBesSekizMove {
  const sloppy = level === "easy";
  switch (view.step) {
    case "give":
      return { type: "give", card: sloppy ? pickRandom(view.hand, random) : chooseGive(view.hand) };
    case "trump": {
      const suit = sloppy ? SUITS.reduce((a, b) => (count(view.hand, b) > count(view.hand, a) ? b : a)) : chooseTrump(view.hand);
      return { type: "trump", suit };
    }
    case "discard": {
      if (sloppy && random() < 0.5) {
        const plain = view.hand.filter((c) => suitOf(c) !== view.trump && rankOf(c) < 13);
        return { type: "discard", card: pickRandom(plain.length > 0 ? plain : view.hand, random) };
      }
      return { type: "discard", card: chooseDiscard(view.hand, view.trump) };
    }
    case "play": {
      const legal = playableCards(view);
      if (sloppy && random() < 0.45) return { type: "play", card: pickRandom(legal, random) };
      if (level !== "hard") return { type: "play", card: legal.length === 1 ? legal[0]! : policyCard(tableOf(view)) };
      const left = view.hand.length;
      const samples = left > 12 ? 90 : left > 6 ? 160 : 240;
      return { type: "play", card: bestCard(tableOf(view), legal, (tricks) => tricks[view.me]!, samples, random) };
    }
  }
}

