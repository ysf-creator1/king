/**
 * Kolay seviye (docs/AI.md §2): temel hatalar elendikten sonra (`guard.ts`) kalan kartlardan
 * çoğunlukla rastgele (%70), bazen basit bir kural (%30). Kontratı elin gücüne bakmadan, kalan haklardan rastgele seçer.
 */
import { SUITS, rankOf, suitOf, trickWinner, type CardId, type PlayerView, type Suit } from "@king/engine/view";
import { withoutBlunders } from "./guard.js";
import { pick, type CardPolicy } from "./policy.js";

/** Rastgele oynama olasılığı; kalan durumlarda basit kural uygulanır. */
export const EASY_RANDOM_SHARE = 0.7;

function lowest(cards: readonly CardId[]): CardId {
  return cards.reduce((a, b) => (rankOf(b) < rankOf(a) ? b : a));
}

function highest(cards: readonly CardId[]): CardId {
  return cards.reduce((a, b) => (rankOf(b) > rankOf(a) ? b : a));
}

/** Kart şu an atılırsa yerdeki eli alır mı (sonra oynayacakları hesaba katmadan). */
function winsNow(view: PlayerView, card: CardId): boolean {
  const plays = view.currentTrick.plays;
  if (plays.length === 0) return true;
  return trickWinner([...plays, { seat: view.seat, card }], view.trump) === view.seat;
}

/**
 * Basit kural.
 * - Ceza oyunu: en küçük kartı at ("ceza kartını alacaksan en küçüğü at").
 * - Koz oyunu: açarken en büyük kart; izlerken eli alan en küçük kart, alamıyorsa en küçük kart.
 */
export function easyRuleCard(view: PlayerView, legal: readonly CardId[]): CardId {
  if (view.contract !== "koz") return lowest(legal);
  if (view.currentTrick.plays.length === 0) return highest(legal);
  const winners = legal.filter((c) => winsNow(view, c));
  return winners.length > 0 ? lowest(winners) : lowest(legal);
}

/** Elde en çok kartı olan renk(ler)den biri. */
function longestSuit(hand: readonly CardId[], rng: () => number): Suit {
  const counts = SUITS.map((s) => hand.filter((c) => suitOf(c) === s).length);
  const max = Math.max(...counts);
  return pick(
    SUITS.filter((_, i) => counts[i] === max),
    rng,
  );
}

export const easyPolicy: CardPolicy = {
  difficulty: "easy",

  chooseCard(view, legal, rng) {
    if (legal.length === 0) throw new Error("Yasal kart yok");
    if (legal.length === 1) return legal[0]!;
    const fine = withoutBlunders(view, legal);
    return rng() < EASY_RANDOM_SHARE ? pick(fine, rng) : easyRuleCard(view, fine);
  },

  chooseContract(view, legal, rng) {
    const contract = pick(legal, rng);
    // Kontrat rastgele; koz rengi en uzun renk (rastgele bir koz rengi, kolay seviyede bile anlamsız olurdu).
    return { contract, trump: contract === "koz" ? longestSuit(view.hand, rng) : null };
  },

  wantsRedeal(view, rng) {
    // Seçen her zaman ister (zayıf elle koz seçmiş olur); diğerleri yarı yarıya.
    return view.selector === view.seat || rng() < 0.5;
  },
};
