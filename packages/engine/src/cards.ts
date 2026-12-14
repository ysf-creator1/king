/** Renkler (suits). Sıra yalnız gösterim içindir; oyunda renkler arasında üstünlük yoktur. */
export const SUITS = ["S", "H", "D", "C"] as const;
export type Suit = (typeof SUITS)[number];

/** Değerler, küçükten büyüğe: 2 en düşük, A en yüksek. */
export const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const;
export type Rank = (typeof RANKS)[number];

export const JACK: Rank = 11;
export const QUEEN: Rank = 12;
export const KING: Rank = 13;
export const ACE: Rank = 14;

export interface Card {
  readonly suit: Suit;
  readonly rank: Rank;
}

/** Kısa, kararlı kimlik: "S14" = Maça As, "H13" = Kupa Papaz. Kayıt ve ağ için. */
export type CardId = `${Suit}${Rank}`;

export function cardId(card: Card): CardId {
  return `${card.suit}${card.rank}`;
}

export function parseCardId(id: string): Card {
  const suit = id[0];
  const rank = Number(id.slice(1));
  if (!SUITS.includes(suit as Suit) || !RANKS.includes(rank as Rank)) {
    throw new Error(`Geçersiz kart kimliği: ${id}`);
  }
  return { suit: suit as Suit, rank: rank as Rank };
}

/** 52 kartlık deste, renk renk ve küçükten büyüğe. */
export function fullDeck(): Card[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ suit, rank })));
}

export function sameCard(a: Card, b: Card): boolean {
  return a.suit === b.suit && a.rank === b.rank;
}
