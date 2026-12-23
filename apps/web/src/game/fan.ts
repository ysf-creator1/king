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
/** Tek sıralı elin üstten boşluğu: kartlar alta yakın dursun (elin altında boşluk kalmasın), ama kenardaki
 *  eğik ve soluk (aşağı inmiş) kart yüksekliğe sığsın. 7 kartta: 60 + kavis 19,8 + köşe ~6 + iniş 6 < 80 + 13,75. */
const SINGLE_ROW_TOP = 60;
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

function rowSlots(count: number, left: number, top: number, row: 0 | 1, step = FAN_STEP): FanSlot[] {
  // Sıkışık elde (14+ kart) eğim ve kavis de adımla birlikte küçülür.
  const squeeze = step / FAN_STEP;
  return Array.from({ length: count }, (_, i) => {
    const k = i - (count - 1) / 2;
    return { x: left + i * step, y: top + k * k * ARC_PER_CARD * squeeze * squeeze, rotate: k * ROT_PER_CARD * squeeze, row };
  });
}

/**
 * n kartın yerleri, elin sırasıyla. 7 ve altı tek sıra; 8–13 iki sıra
 * (arka sıra ⌈n/2⌉, ön sıra ⌊n/2⌋, yarım adım kaydırılmış). Yatayda `width` içinde ortalanır.
 */
export function fanLayout(n: number, width = FAN_REF_WIDTH): FanLayout {
  const maxArc = (m: number) => ((m - 1) / 2) ** 2 * ARC_PER_CARD;
  if (n <= 7) {
    // Dar yerleşimde (büyük kart ayarı) kartlar sığacak kadar üst üste biner.
    const step = n <= 1 ? FAN_STEP : Math.min(FAN_STEP, (width - 8 - CARD_W) / (n - 1));
    const span = n === 0 ? 0 : (n - 1) * step + CARD_W;
    const slots = rowSlots(n, (width - span) / 2, TOP_PAD + SINGLE_ROW_TOP, 0, step);
    return { slots, width, height: TOP_PAD + FRONT_DROP + CARD_H + maxArc(6) };
  }
  const back = Math.ceil(n / 2);
  const front = n - back;
  // 14'ten çok kart (3-5-8'de 16–20): sıra genişliğe sığsın diye kartlar daha çok üst üste biner.
  const step = Math.min(FAN_STEP, (width - 8 - CARD_W - FRONT_SHIFT) / Math.max(1, back - 1));
  const shift = Math.min(FRONT_SHIFT, step / 2);
  const span = Math.max((back - 1) * step + CARD_W, shift + (front - 1) * step + CARD_W);
  const left = (width - span) / 2;
  const slots = [...rowSlots(back, left, TOP_PAD, 0, step), ...rowSlots(front, left + shift, TOP_PAD + FRONT_DROP, 1, step)];
  const squeeze = step / FAN_STEP;
  return { slots, width, height: TOP_PAD + FRONT_DROP + CARD_H + maxArc(back) * squeeze * squeeze };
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

/** Yatay ekranda elin kavisi daha düz: yükseklik dar. */
const ROW_ARC = 0.35;
/** Oynanamaz kartın aşağı inişi (FanHand.module.css → .dim > span). */
const DIM_DROP = 6;

/**
 * Yatay ekran: bütün el tek sırada, verilen genişliğe sığacak kadar üst üste (ölçeklenmeden).
 * Kenardaki kartlar kenardan en az 6 px içeride kalır.
 */
export function fanRowLayout(n: number, width: number): FanLayout {
  const step = n <= 1 ? 0 : Math.min(FAN_STEP, (width - 12 - CARD_W) / (n - 1));
  const span = n === 0 ? 0 : (n - 1) * step + CARD_W;
  const squeeze = step / FAN_STEP;
  const left = (width - span) / 2;
  const slots: FanSlot[] = Array.from({ length: n }, (_, i) => {
    const k = i - (n - 1) / 2;
    return { x: left + i * step, y: TOP_PAD + k * k * ARC_PER_CARD * ROW_ARC * squeeze * squeeze, rotate: k * ROT_PER_CARD * 0.6 * squeeze, row: 0 };
  });
  const maxK = Math.max(0, (n - 1) / 2);
  // Kenardaki kart eğik: alt köşesi düz kartın altından taşar. Oynanamaz kart da biraz aşağı iner
  // (FanHand.module.css .dim). İkisi de yüksekliğe girmezse el ekranın altında kesilir.
  const tilt = (maxK * ROT_PER_CARD * 0.6 * squeeze * Math.PI) / 180;
  const corner = Math.max(0, (CARD_W / 2) * Math.sin(tilt) - (CARD_H / 2) * (1 - Math.cos(tilt)));
  return { slots, width, height: TOP_PAD + CARD_H + maxK * maxK * ARC_PER_CARD * ROW_ARC * squeeze * squeeze + corner + DIM_DROP + 2 };
}
