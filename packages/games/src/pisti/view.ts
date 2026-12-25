/** Pişti: görüş, hamleler, puan hesabı. */
import { isRecord, type BaseView, type RuleField } from "../core.js";
import { isCardId, rankOf, suitOf, type CardId } from "../cards/tricks.js";

export interface PistiRules {
  /** 4 kişide: `partners` karşılıklılar eş, `solo` herkes kendi adına. 2 kişide anlamı yok. */
  readonly mode: "partners" | "solo";
  /** Bu puana ulaşan olunca (el sonunda) oyun biter. */
  readonly target: number;
}

export const PISTI_FIELDS: readonly RuleField<PistiRules>[] = [
  { key: "mode", kind: "choice", options: ["partners", "solo"], fallback: "partners" },
  { key: "target", kind: "choice", options: [51, 101, 151], fallback: 151 },
];

/** Karşılıklı oturanlar eş mi. Eski kayıtta `mode` yoktur: 4 kişi hep eşliydi. */
export const pistiPartners = (rules: PistiRules, players: number): boolean => players === 4 && rules.mode !== "solo";

export const JACK = 11;

export type PistiMove = { readonly type: "play"; readonly card: CardId };

export interface LastPlay {
  readonly seat: number;
  readonly card: CardId;
  /** Altındaki kart (aldıysa görünsün diye). */
  readonly on: CardId | null;
  readonly captured: boolean;
  /** Pişti puanı (10 ya da 20); yoksa 0. */
  readonly pisti: number;
}

export interface PistiView extends BaseView<PistiRules> {
  readonly hand: readonly CardId[];
  readonly handCounts: readonly number[];
  readonly dealer: number;
  readonly deckCount: number;
  /** Yerdeki kartlar alttan üste; ilk dağıtımın kapalı üçü `null`. */
  readonly pile: readonly (CardId | null)[];
  /** Bu elde herkesin aldığı kart sayısı ve piştileri. */
  readonly takenCounts: readonly number[];
  readonly pistis: readonly (readonly number[])[];
  /** Bu elde açık oynanmış bütün kartlar (yapay zekâ ve sayaç için). */
  readonly seen: readonly CardId[];
  readonly lastPlay: LastPlay | null;
  /** Eşli oyunda karşılıklılar takım. */
  readonly partners: boolean;
}

/** Kartın puanı: vale 1, as 1, sinek ikili 2, karo onlu 3. */
export function cardPoints(card: CardId): number {
  if (card === "C2") return 2;
  if (card === "D10") return 3;
  const rank = rankOf(card);
  return rank === JACK || rank === 14 ? 1 : 0;
}

/** Bu kartla yerdekiler alınır mı. */
export function captures(card: CardId, top: CardId | null | undefined): boolean {
  if (top === null || top === undefined) return false;
  return rankOf(card) === JACK || rankOf(card) === rankOf(top);
}

export const teamOf = (seat: number, partners: boolean) => (partners ? seat % 2 : seat);

export function parsePistiMove(raw: unknown): PistiMove | null {
  return isRecord(raw) && raw.type === "play" && isCardId(raw.card) ? { type: "play", card: raw.card } : null;
}

export { rankOf, suitOf };
