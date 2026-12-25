/** 3-5-8: görüş, hamleler ve görüşten çıkarılabilenler (docs/kurallar/3-5-8.md). */
import type { CardId, Suit } from "@king/engine";
import { isRecord, type BaseView, type RuleField } from "../core.js";
import { isCardId, isSuit, legalCards, rankOf, suitOf, type DoneTrick, type Play, type TrickRules } from "../cards/tricks.js";

export interface UcBesSekizRules {
  readonly rounds: number;
  /** Önceki dağıtımda fazla alan, eksik alanla kart değiştirir. */
  readonly exchange: boolean;
}

export const UC_BES_SEKIZ_FIELDS: readonly RuleField<UcBesSekizRules>[] = [
  { key: "rounds", kind: "choice", options: [3, 6, 9], fallback: 6 },
  { key: "exchange", kind: "toggle", fallback: true },
];

export const PLAYERS = 3;
export const HAND_SIZE = 16;
export const KITTY = 4;
/** Koltuğun hedefi: dağıtan 8, sonraki (ekranda sağındaki; oyun saatin tersine döner) 5, öbürü 3. */
export const targetOf = (dealer: number, seat: number): number => [8, 5, 3][(seat - dealer + PLAYERS) % PLAYERS]!;

/** Geçebilen geçer, rengi olmayan kozlar; koz istendiği an açılabilir. */
export const TRICK_RULES: TrickRules = { mustBeat: true, mustRuff: true, trumpBreak: false };

export interface Exchange {
  readonly from: number;
  readonly to: number;
}

export type UcBesSekizMove =
  /** Fazla alan, eksik alana bir kart verir; karşılığında o rengin en büyüğünü alır. */
  | { readonly type: "give"; readonly card: CardId }
  | { readonly type: "trump"; readonly suit: Suit }
  /** Dağıtan dipteki 4 kartı aldıktan sonra 4 kartı birer birer gömer. */
  | { readonly type: "discard"; readonly card: CardId }
  | { readonly type: "play"; readonly card: CardId };

export interface UcBesSekizView extends BaseView<UcBesSekizRules> {
  readonly step: "give" | "trump" | "discard" | "play";
  readonly dealer: number;
  readonly targets: readonly number[];
  readonly hand: readonly CardId[];
  readonly handCounts: readonly number[];
  /** Sırası gelen değişimler (ilki şimdiki). */
  readonly exchanges: readonly Exchange[];
  /** Son değişimde verdiğim ya da aldığım kartlar: yalnız ikisine görünür. */
  readonly lastSwap: { readonly from: number; readonly to: number; readonly gave: CardId | null; readonly got: CardId | null } | null;
  readonly trump: Suit | null;
  /** Gömdüğüm kartlar (yalnız dağıtana). */
  readonly buried: readonly CardId[];
  readonly trick: readonly Play[];
  readonly history: readonly DoneTrick[];
  readonly tricks: readonly number[];
}

/** Verilen kartın karşılığı: alanın elindeki o rengin en büyüğü (verilen kart dahil). */
export function returnFor(hand: readonly CardId[], given: CardId): CardId {
  return [...hand, given].filter((c) => suitOf(c) === suitOf(given)).reduce((a, b) => (rankOf(b) > rankOf(a) ? b : a));
}

/** Önceki dağıtımın sonucuna göre değişimler: fazla alanlar eksik alanlara, fark kadar kart. */
export function exchangesFor(deltas: readonly number[], dealer: number): Exchange[] {
  const order = Array.from({ length: PLAYERS }, (_, i) => (dealer + 1 + i) % PLAYERS);
  const plus = order.filter((s) => deltas[s]! > 0);
  const minus = order.filter((s) => deltas[s]! < 0);
  const out: Exchange[] = [];
  const need = deltas.map((d) => Math.max(0, -d));
  for (const from of plus) {
    let left = deltas[from]!;
    for (const to of minus) {
      const n = Math.min(left, need[to]!);
      for (let i = 0; i < n; i++) out.push({ from, to });
      left -= n;
      need[to]! -= n;
    }
  }
  return out;
}

export function playableCards(view: UcBesSekizView): CardId[] {
  if (view.phase !== "play" || view.turn !== view.me) return [];
  if (view.step === "play") return legalCards(view.hand, { trick: view.trick, trump: view.trump, broken: true, rules: TRICK_RULES });
  if (view.step === "give" || view.step === "discard") return [...view.hand];
  return [];
}

export function parseUcBesSekizMove(raw: unknown): UcBesSekizMove | null {
  if (!isRecord(raw)) return null;
  switch (raw.type) {
    case "give":
    case "discard":
    case "play":
      return isCardId(raw.card) ? { type: raw.type, card: raw.card } : null;
    case "trump":
      return isSuit(raw.suit) ? { type: "trump", suit: raw.suit } : null;
    default:
      return null;
  }
}
