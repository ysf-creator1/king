/**
 * Hızlı hesap için kartların sayısal dizinleri: `suitIndex * 13 + (rank - 2)`.
 * Dizin sırası `ALL_CARD_IDS` ile aynıdır (♠ ♥ ♦ ♣, her renkte 2 → As).
 */
import { ALL_CARD_IDS, SUITS, isPenaltyCard, rankOf, suitOf, type CardId, type ContractKind, type Suit } from "@king/engine/view";

export const CARD_COUNT = 52;

/** Dizinden kart kimliği. */
export const ID_OF: readonly CardId[] = ALL_CARD_IDS;
/** Dizinden renk dizini (0–3, `SUITS` sırası). */
export const SUIT_OF: readonly number[] = ALL_CARD_IDS.map((id) => SUITS.indexOf(suitOf(id)));
/** Dizinden değer (2–14). */
export const RANK_OF: readonly number[] = ALL_CARD_IDS.map((id) => rankOf(id));

const INDEX = new Map<CardId, number>(ALL_CARD_IDS.map((id, i) => [id, i]));

export function indexOf(id: CardId): number {
  const i = INDEX.get(id);
  if (i === undefined) throw new Error(`Geçersiz kart kimliği: ${id}`);
  return i;
}

export function suitIndex(suit: Suit): number {
  return SUITS.indexOf(suit);
}

/** Rengin ilk kartının dizini; renkteki kartlar `first .. first + 12`. */
export function suitStart(suit: number): number {
  return suit * 13;
}

const PENALTY_MASKS = new Map<ContractKind, readonly boolean[]>();

/** Kontratın cezalı kartları, dizine göre. */
export function penaltyMask(kind: ContractKind): readonly boolean[] {
  let mask = PENALTY_MASKS.get(kind);
  if (mask === undefined) {
    mask = ALL_CARD_IDS.map((id) => isPenaltyCard(kind, id));
    PENALTY_MASKS.set(kind, mask);
  }
  return mask;
}
