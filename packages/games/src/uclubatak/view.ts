/** Gömmeli Batak: görüş, hamleler ve görüşten çıkarılabilenler (docs/kurallar/uclubatak.md). */
import type { CardId, Suit } from "@king/engine";
import { isRecord, type BaseView, type RuleField } from "../core.js";
import { isCardId, isSuit, legalCards, type DoneTrick, type Play, type TrickRules } from "../cards/tricks.js";

export interface UcluBatakRules {
  /** İhale buradan başlar; herkes geçerse ilk konuşana bir eksiği kalır. */
  readonly minBid: number;
  readonly rounds: number;
  /** Açık: yerdeki dört kart önce açılır ve alınır, sonra dört kart indirilir. Kapalıyken görmeden indirilir. */
  readonly open: boolean;
}

export const UCLU_BATAK_FIELDS: readonly RuleField<UcluBatakRules>[] = [
  { key: "rounds", kind: "choice", options: [3, 6, 9, 12], fallback: 6 },
  { key: "minBid", kind: "choice", options: [6, 7, 8], fallback: 7 },
  { key: "open", kind: "toggle", fallback: false },
];

export const UCLU_BATAK_PLAYERS = 3;
export const UCLU_BATAK_HAND = 16;
export const DIP_SIZE = 4;
/** İhaleden çekil. */
export const UCLU_BATAK_PASS = 0;
export const UCLU_BATAK_TRICKS: TrickRules = { mustBeat: true, mustRuff: true, trumpBreak: true };

export type UcluBatakMove =
  /** `UCLU_BATAK_PASS` (0): ihaleden çekil. */
  | { readonly type: "bid"; readonly bid: number }
  | { readonly type: "trump"; readonly suit: Suit }
  /** Açılan dibi ele al. */
  | { readonly type: "take" }
  /** Dört kartı birden göm. */
  | { readonly type: "bury"; readonly cards: readonly CardId[] }
  | { readonly type: "play"; readonly card: CardId };

export interface UcluBatakView extends BaseView<UcluBatakRules> {
  /** `take`: dip açıldı, masada duruyor (yalnız `open` ayarında). */
  readonly step: "bid" | "trump" | "take" | "bury" | "play";
  readonly dealer: number;
  readonly hand: readonly CardId[];
  readonly handCounts: readonly number[];
  /** Herkesin son sözü: sayı, 0 (pas) ya da henüz konuşmadı (null). */
  readonly bids: readonly (number | null)[];
  readonly declarer: number | null;
  readonly contract: number | null;
  readonly trump: Suit | null;
  readonly broken: boolean;
  /** Dipten çıkan kartlar: yalnız ihaleciye (olağan oyunda dört kart indirdikten sonra); el bitince herkese. Yoksa boş. */
  readonly dip: readonly CardId[];
  /** Dip hâlâ masada mı. */
  readonly dipOnTable: boolean;
  /** Gömülenler: yalnız gömene; el bitince herkese. */
  readonly buried: readonly CardId[];
  readonly trick: readonly Play[];
  readonly history: readonly DoneTrick[];
  readonly tricks: readonly number[];
}

/** Sıradakinin söyleyebileceği en küçük sayı; söyleyemiyorsa null. */
export function ucluBatakLowest(view: Pick<UcluBatakView, "bids" | "rules">): number | null {
  const next = Math.max(view.rules.minBid, 1 + Math.max(0, ...view.bids.map((b) => b ?? 0)));
  return next > UCLU_BATAK_HAND ? null : next;
}

export function ucluBatakPlayable(view: UcluBatakView): CardId[] {
  if (view.phase !== "play" || view.turn !== view.me) return [];
  if (view.step === "bury") return [...view.hand];
  if (view.step !== "play") return [];
  return legalCards(view.hand, { trick: view.trick, trump: view.trump, broken: view.broken, rules: UCLU_BATAK_TRICKS });
}

export function parseUcluBatakMove(raw: unknown): UcluBatakMove | null {
  if (!isRecord(raw)) return null;
  switch (raw.type) {
    case "bid":
      return typeof raw.bid === "number" && Number.isInteger(raw.bid) && raw.bid >= UCLU_BATAK_PASS && raw.bid <= UCLU_BATAK_HAND ? { type: "bid", bid: raw.bid } : null;
    case "trump":
      return isSuit(raw.suit) ? { type: "trump", suit: raw.suit } : null;
    case "take":
      return { type: "take" };
    case "bury":
      return Array.isArray(raw.cards) && raw.cards.length === DIP_SIZE && raw.cards.every(isCardId) && new Set(raw.cards).size === DIP_SIZE ? { type: "bury", cards: raw.cards as CardId[] } : null;
    case "play":
      return isCardId(raw.card) ? { type: "play", card: raw.card } : null;
    default:
      return null;
  }
}
