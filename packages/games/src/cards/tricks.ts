/** El almalı kart oyunlarının (Batak, 3-5-8) ortak kuralları: yasal kartlar ve görüşten çıkarılanlar. */
import { SUITS, isCardId, rankOf, suitOf, trickWinner, type CardId, type Suit } from "@king/engine";

export interface Play {
  readonly seat: number;
  readonly card: CardId;
}

export interface DoneTrick {
  readonly plays: readonly Play[];
  readonly winner: number;
}

export interface TrickRules {
  /** Yerdeki kartı geçebilen geçmek zorunda. */
  readonly mustBeat: boolean;
  /** Renk yoksa koz atmak zorunlu. */
  readonly mustRuff: boolean;
  /** Koz kırılmadan (bir ele atılmadan) kozla açılmaz. */
  readonly trumpBreak: boolean;
}

export interface TrickContext {
  readonly trick: readonly Play[];
  readonly trump: Suit | null;
  readonly broken: boolean;
  readonly rules: TrickRules;
}

const orAll = (subset: CardId[], all: readonly CardId[]): CardId[] => (subset.length > 0 ? subset : [...all]);

/** Elden atılabilecek kartlar, elin sırasıyla. */
export function legalCards(hand: readonly CardId[], { trick, trump, broken, rules }: TrickContext): CardId[] {
  const first = trick[0];
  if (first === undefined) {
    if (!rules.trumpBreak || broken || trump === null) return [...hand];
    return orAll(
      hand.filter((c) => suitOf(c) !== trump),
      hand,
    );
  }
  const led = suitOf(first.card);
  const trumpsDown = trump === null ? [] : trick.filter((p) => suitOf(p.card) === trump).map((p) => rankOf(p.card));
  const follow = hand.filter((c) => suitOf(c) === led);
  if (follow.length > 0) {
    // Üstüne koz atılmış renkte büyütmek gerekmez: kart zaten eli alamaz.
    if (!rules.mustBeat || (led !== trump && trumpsDown.length > 0)) return follow;
    const high = Math.max(...trick.filter((p) => suitOf(p.card) === led).map((p) => rankOf(p.card)));
    return orAll(
      follow.filter((c) => rankOf(c) > high),
      follow,
    );
  }
  const trumps = hand.filter((c) => suitOf(c) === trump);
  if (trumps.length === 0) return [...hand];
  const high = Math.max(0, ...trumpsDown);
  const over = rules.mustBeat
    ? orAll(
        trumps.filter((c) => rankOf(c) > high),
        trumps,
      )
    : trumps;
  if (rules.mustRuff) return over;
  return hand.filter((c) => suitOf(c) !== trump || over.includes(c));
}

export const winnerOf = (trick: readonly Play[], trump: Suit | null): number => trickWinner(trick as never, trump);

/** Kart yardımcıları: yapay zekâ dosyaları motoru doğrudan içeri alamaz, buradan alır. */
export { SUITS, rankOf, suitOf } from "@king/engine";
export type { CardId, Suit } from "@king/engine";

export const isSuit = (v: unknown): v is Suit => SUITS.includes(v as Suit);
export { isCardId };

/** Oynanan elerde rengi olmadığı görülen oyuncular: `voids[koltuk]` renk listesi. */
export function shownVoids(players: number, history: readonly DoneTrick[], trick: readonly Play[]): Suit[][] {
  const voids = Array.from({ length: players }, () => new Set<Suit>());
  for (const plays of [...history.map((t) => t.plays), trick]) {
    const led = plays[0] && suitOf(plays[0].card);
    for (const p of plays) if (led !== undefined && suitOf(p.card) !== led) voids[p.seat]!.add(led);
  }
  return voids.map((v) => [...v]);
}

/** Gösterim sırası: koz en solda, siyah ve kırmızı renkler dönüşümlü, büyükten küçüğe. */
export function sortHand(hand: readonly CardId[], trump: Suit | null): CardId[] {
  const order: Suit[] = ["S", "H", "C", "D"];
  if (trump !== null) while (order[0] !== trump) order.push(order.shift()!);
  return [...hand].sort((a, b) => order.indexOf(suitOf(a)) - order.indexOf(suitOf(b)) || rankOf(b) - rankOf(a));
}
