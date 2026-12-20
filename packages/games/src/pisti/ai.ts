/**
 * Pişti yapay zekâsı (yalnız görüş).
 * - Kolay: pişti fırsatını kaçırmaz, alabiliyorsa çoğu zaman alır, yoksa rastgele atar; valeyi boşa harcamaz.
 * - Orta: alabildiğini alır (pişti önce), valeyi değerli yere saklar; atarken rakibin alamayacağı kartı seçer.
 * - Zor: kalan kartları sayar; her kartın kazancından rakibin hemen alma ihtimali ile o yığının değerini düşer.
 *   (Örneklemeli arama da denendi, 20.12.2026: aynı dağıtımlarla 1400 elde bundan farkı ölçülemedi; telefonda boşuna yorar.)
 */
import { pickRandom, type Level } from "../core.js";
import { JACK, cardPoints, captures, rankOf, teamOf, type PistiMove, type PistiView } from "./view.js";
import type { CardId } from "../cards/tricks.js";

/** Yığının bana değeri: kart puanları + çoğunluğa katkı. Kapalı kartlar ortalama sayılır. */
function pileValue(pile: readonly (CardId | null)[]): number {
  return pile.reduce((sum, c) => sum + (c === null ? 0.35 : cardPoints(c)) + 0.12, 0);
}

/** Görülmemiş kartlarda bu sayıdan kaç tane kaldı. */
function unseenOf(view: PistiView, rank: number): number {
  const seen = [...view.seen, ...view.hand].filter((c) => rankOf(c) === rank).length;
  return Math.max(0, 4 - seen);
}

function unseenTotal(view: PistiView): number {
  return Math.max(1, 52 - view.seen.length - view.hand.length - view.pile.filter((c) => c === null).length);
}

export function decidePisti(view: PistiView, level: Level, random: () => number): PistiMove {
  const top = view.pile.at(-1) ?? null;
  const hand = view.hand;
  const takers = hand.filter((c) => captures(c, top));
  // Vale, başka kart varken boş yere ya da alamayacağı yere atılmaz; alırken de önce öbür kartlar denenir.
  const plain = (cards: readonly CardId[]) => {
    const rest = cards.filter((c) => rankOf(c) !== JACK);
    return rest.length > 0 ? rest : cards;
  };
  if (level === "easy") {
    // Tek kartın aynısı eldeyse pişti.
    const pisti = view.pile.length === 1 && view.pile[0] !== null ? takers.find((c) => rankOf(c) === rankOf(top!)) : undefined;
    if (pisti) return { type: "play", card: pisti };
    if (takers.length > 0 && random() < 0.85) return { type: "play", card: pickRandom(plain(takers), random) };
    return { type: "play", card: pickRandom(plain(hand), random) };
  }
  const next = (view.me + 1) % view.players;
  const nextIsFoe = teamOf(next, view.partners) !== teamOf(view.me, view.partners);
  const nextCards = view.handCounts[next] ?? 0;
  const score = (card: CardId): number => {
    if (captures(card, top)) {
      const single = view.pile.length === 1 && view.pile[0] !== null;
      const pisti = single && rankOf(card) === rankOf(top!) ? (rankOf(card) === JACK ? 20 : 10) : 0;
      // Valeyi az değerli yığına harcama.
      const jackCost = rankOf(card) === JACK && rankOf(top!) !== JACK ? 1.6 : 0;
      return 5 + pileValue(view.pile) + cardPoints(card) + pisti - jackCost;
    }
    // Atınca yığın büyür; sıradaki rakip alabilir.
    const after = [...view.pile, card];
    const value = pileValue(after);
    if (!nextIsFoe || nextCards === 0) return -cardPoints(card) * 0.2 - (rankOf(card) === JACK ? 3 : 0);
    let chance: number;
    if (level === "medium") chance = unseenOf(view, rankOf(card)) >= 2 ? 0.5 : 0.2;
    else {
      const left = unseenTotal(view);
      const same = unseenOf(view, rankOf(card));
      const jacks = rankOf(card) === JACK ? 0 : unseenOf(view, JACK);
      const miss = (k: number) => Math.pow(1 - k / left, nextCards);
      chance = 1 - miss(same + jacks);
      // Boş yere tek kart: aynısı gelirse pişti.
      if (view.pile.length === 0) return -(1 - miss(same)) * 10 - (1 - miss(jacks)) * value - cardPoints(card) * 0.3 - (rankOf(card) === JACK ? 4 : 0);
    }
    const emptyPisti = view.pile.length === 0 && level === "medium" ? 3 : 0;
    return -chance * value - emptyPisti - (rankOf(card) === JACK ? 4 : 0) - cardPoints(card) * 0.3;
  };
  const ranked = hand.map((card) => ({ card, v: score(card) + random() * 0.01 })).sort((a, b) => b.v - a.v);
  return { type: "play", card: ranked[0]!.card };
}
