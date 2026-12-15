/**
 * Yelpaze el yerleşimi (docs/TASARIM.md §3). Koordinatlar 390 px genişlikteki referans
 * ekrana göredir; bileşen gerekirse ölçekler.
 */
import { rankOf, suitOf, type CardId, type Suit } from "@king/engine";

/** Kart boyutu: CSS'teki --card-w / --card-h ile aynı olmalı (theme/global.css). */
export const CARD_W = 70;
export const CARD_H = 100;
export const FAN_STEP = 46;
/** Ön sıranın arka sıraya göre yatay kayması (yarım adım). */
export const FRONT_SHIFT = 23;
/** Ön sıranın arka sıraya göre dikey kayması (tasarım 594 → 684, kart küçülünce oranla). */
export const FRONT_DROP = 80;
export const ROT_PER_CARD = 3.5;
export const ARC_PER_CARD = 2.2;
/** Seçilen / önerilen kartın yükselme miktarı. */
export const RAISE = 26;
export const FAN_REF_WIDTH = 390;
/** Tek sıralı elin üstten boşluğu: kartlar iki sıralı elin ortasına denk gelsin. */
const SINGLE_ROW_TOP = 46;
const TOP_PAD = RAISE + 4;

export interface FanSlot {
  readonly x: number;
  readonly y: number;
  readonly rotate: number;
  readonly row: 0 | 1;
}

export interface FanLayout {
  readonly slots: FanSlot[];
  readonly width: number;
  readonly height: number;
}

function rowSlots(count: number, left: number, top: number, row: 0 | 1): FanSlot[] {
  return Array.from({ length: count }, (_, i) => {
    const k = i - (count - 1) / 2;
    return { x: left + i * FAN_STEP, y: top + k * k * ARC_PER_CARD, rotate: k * ROT_PER_CARD, row };
  });
}

/**
 * n kartın yerleri, elin sırasıyla. 7 ve altı tek sıra; 8–13 iki sıra
 * (arka sıra ⌈n/2⌉, ön sıra ⌊n/2⌋, yarım adım kaydırılmış). Yatayda `width` içinde ortalanır.
 */
export function fanLayout(n: number, width = FAN_REF_WIDTH): FanLayout {
  const maxArc = (m: number) => ((m - 1) / 2) ** 2 * ARC_PER_CARD;
  if (n <= 7) {
    const span = n === 0 ? 0 : (n - 1) * FAN_STEP + CARD_W;
    const slots = rowSlots(n, (width - span) / 2, TOP_PAD + SINGLE_ROW_TOP, 0);
    return { slots, width, height: TOP_PAD + FRONT_DROP + CARD_H + maxArc(6) };
  }
  const back = Math.ceil(n / 2);
  const front = n - back;
  const span = Math.max((back - 1) * FAN_STEP + CARD_W, FRONT_SHIFT + (front - 1) * FAN_STEP + CARD_W);
  const left = (width - span) / 2;
  const slots = [...rowSlots(back, left, TOP_PAD, 0), ...rowSlots(front, left + FRONT_SHIFT, TOP_PAD + FRONT_DROP, 1)];
  return { slots, width, height: TOP_PAD + FRONT_DROP + CARD_H + maxArc(back) };
}

/** Elde gösterim sırası: ♠ ♥ ♣ ♦ (siyah–kırmızı sırayla). */
export const HAND_SUIT_ORDER: readonly Suit[] = ["S", "H", "C", "D"];

/** Eli gösterim için sıralar: renklere göre gruplu, renk içinde büyükten küçüğe (ya da ayara göre küçükten büyüğe). */
export function sortForHand(
  cards: readonly CardId[],
  order: readonly Suit[] = HAND_SUIT_ORDER,
  ranks: "desc" | "asc" = "desc",
): CardId[] {
  const sign = ranks === "asc" ? -1 : 1;
  return [...cards].sort((a, b) => {
    const bySuit = order.indexOf(suitOf(a)) - order.indexOf(suitOf(b));
    return bySuit !== 0 ? bySuit : sign * (rankOf(b) - rankOf(a));
  });
}
