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
  if (!SUITS.includes(suit as Suit) || !RANKS.includes(rank as Rank) || id.slice(1) !== String(rank)) {
    throw new Error(`Geçersiz kart kimliği: ${id}`);
  }
  return { suit: suit as Suit, rank: rank as Rank };
}

/** 52 kartlık deste, renk renk ve küçükten büyüğe. */
export function fullDeck(): Card[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ suit, rank })));
}

/** 52 kartın kimlikleri, `fullDeck()` sırasıyla. */
export const ALL_CARD_IDS: readonly CardId[] = fullDeck().map(cardId);

const RANK_OF = new Map<string, Rank>(fullDeck().map((c) => [cardId(c), c.rank]));
const SORT_KEY = new Map<string, number>(ALL_CARD_IDS.map((id, i) => [id, i]));

export function isCardId(value: unknown): value is CardId {
  return typeof value === "string" && RANK_OF.has(value);
}

export function suitOf(id: CardId): Suit {
  return id[0] as Suit;
}

export function rankOf(id: CardId): Rank {
  const rank = RANK_OF.get(id);
  if (rank === undefined) throw new Error(`Geçersiz kart kimliği: ${id}`);
  return rank;
}

/** Kartları renk (♠ ♥ ♦ ♣) ve değere göre sıralı yeni bir dizi olarak döner. */
export function sortCards(cards: readonly CardId[]): CardId[] {
  return [...cards].sort((a, b) => (SORT_KEY.get(a) ?? 0) - (SORT_KEY.get(b) ?? 0));
}

export function sameCard(a: Card, b: Card): boolean {
  return a.suit === b.suit && a.rank === b.rank;
}
