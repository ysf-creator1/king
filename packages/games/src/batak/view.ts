/**
 * Batak: görüş, hamleler ve görüşten çıkarılabilen her şey.
 * Eşlide koz söylenince ihalecinin eşi elini yere açar: o el herkese açık bilgidir (`openHand`) ve ihaleci oynar.
 */
import type { CardId, Suit } from "@king/engine";
import { isRecord, type BaseView, type RuleField } from "../core.js";
import { isCardId, isSuit, legalCards, type DoneTrick, type Play, type TrickRules } from "../cards/tricks.js";

export interface BatakRules {
  /** `auction`: ihaleli tekli; `partners`: ihaleli, karşılıklı eşli; `spades`: koz hep maça, herkes söyler. */
  readonly mode: "auction" | "partners" | "spades";
  /** İhale buradan başlar; herkes geçerse ilk konuşana bir eksiği kalır. */
  readonly minBid: number;
  readonly rounds: number;
  readonly mustBeat: boolean;
  readonly trumpBreak: boolean;
  /** Hiç el alamayan ihale kadar eksi yazar. */
  readonly zeroPenalty: boolean;
}

export const BATAK_FIELDS: readonly RuleField<BatakRules>[] = [
  // Eşlide iki kişinin elleri birlikte sayılır: ihale olağan olarak 8'den başlar.
  { key: "mode", kind: "choice", options: ["auction", "partners", "spades"], fallback: "auction", implies: { auction: { minBid: 5 }, partners: { minBid: 8 } } },
  // Koz maçada ihale yok: herkes en az 1 söyler.
  { key: "minBid", kind: "choice", options: [4, 5, 6, 7, 8], fallback: 5, shown: (rules) => rules.mode !== "spades" },
  { key: "rounds", kind: "choice", options: [5, 10, 13], fallback: 10 },
  { key: "mustBeat", kind: "toggle", fallback: true },
  { key: "trumpBreak", kind: "toggle", fallback: true },
  { key: "zeroPenalty", kind: "toggle", fallback: true, shown: (rules) => rules.mode !== "spades" },
];

export const PASS = 0;
export const MAX_BID = 13;

export type BatakMove =
  /** `PASS` (0): ihaleden çekil. */
  | { readonly type: "bid"; readonly bid: number }
  | { readonly type: "trump"; readonly suit: Suit }
  | { readonly type: "play"; readonly card: CardId };

export interface BatakView extends BaseView<BatakRules> {
  readonly step: "bid" | "trump" | "play";
  readonly dealer: number;
  readonly hand: readonly CardId[];
  readonly handCounts: readonly number[];
  /** Herkesin son sözü: sayı, `PASS` ya da henüz konuşmadı (null). */
  readonly bids: readonly (number | null)[];
  /** İhaleyi alan ve sayısı (koz maçada null: herkes kendi sözünü tutar). */
  readonly declarer: number | null;
  readonly contract: number | null;
  readonly trump: Suit | null;
  /** Koz bir ele atıldı mı. */
  readonly broken: boolean;
  readonly trick: readonly Play[];
  /** Bu elde tamamlanan eller; hepsi açık oynandı. */
  readonly history: readonly DoneTrick[];
  /** Kim kaç el aldı. */
  readonly tricks: readonly number[];
  /** Eşli: eli yere açılan koltuk (ihalecinin eşi); açık el yoksa null. Onun sırasında kartı ihaleci seçer. */
  readonly openSeat: number | null;
  /** Yerdeki açık el; herkes görür. */
  readonly openHand: readonly CardId[];
}

/** Koz maçada sözünden bu kadar fazla alan da batar. */
export const SPADES_OVER = 3;
/** Koz maçada elin puanı: söz tutulduysa (3'ten az fazlayla) söz kadar artı, yoksa söz kadar eksi. */
export const spadesPoints = (bid: number, tricks: number): number => (tricks >= bid && tricks < bid + SPADES_OVER ? bid : -bid);

export const isTeamGame = (rules: BatakRules): boolean => rules.mode === "partners";
/** Aynı takım aynı sayı. */
export const teamsOf = (rules: BatakRules): number[] => [0, 1, 2, 3].map((s) => (isTeamGame(rules) ? s % 2 : s));

/** Eli yere açılan koltuk: eşlide koz söylendikten sonra ihalecinin eşi. */
export const openSeatOf = (at: Pick<BatakView, "rules" | "step" | "declarer">): number | null =>
  isTeamGame(at.rules) && at.step === "play" && at.declarer !== null ? (at.declarer + 2) % 4 : null;

/** Bu koltuğun sırasında kararı veren: açık elin kartını ihaleci seçer. */
export const playerFor = (at: Pick<BatakView, "rules" | "step" | "declarer">, seat: number): number => (seat === openSeatOf(at) ? at.declarer! : seat);

export const trickRules = (rules: BatakRules): TrickRules => ({ mustBeat: rules.mustBeat, mustRuff: true, trumpBreak: rules.trumpBreak });

/** Sıradaki oyuncunun söyleyebileceği en küçük sayı; söyleyemiyorsa null. */
export function lowestBid(view: Pick<BatakView, "bids" | "rules">): number | null {
  if (view.rules.mode === "spades") return 1;
  const next = Math.max(view.rules.minBid, 1 + Math.max(0, ...view.bids.map((b) => b ?? 0)));
  return next > MAX_BID ? null : next;
}

/** Sıradaki elden atılabilecek kartlar; kararı ben vermiyorsam boş. Sıra açık eldeyse onun kartları. */
export function playableCards(view: BatakView): CardId[] {
  if (view.phase !== "play" || view.step !== "play" || view.turn === null || playerFor(view, view.turn) !== view.me) return [];
  return legalCards(view.turn === view.openSeat ? view.openHand : view.hand, { trick: view.trick, trump: view.trump, broken: view.broken, rules: trickRules(view.rules) });
}

/** Takımın (eşsizse oyuncunun) aldığı el. */
export function sideTricks(view: Pick<BatakView, "rules" | "tricks">, seat: number): number {
  const teams = teamsOf(view.rules);
  return view.tricks.reduce((sum, n, s) => sum + (teams[s] === teams[seat] ? n : 0), 0);
}

export function parseBatakMove(raw: unknown): BatakMove | null {
  if (!isRecord(raw)) return null;
  switch (raw.type) {
    case "bid":
      return typeof raw.bid === "number" && Number.isInteger(raw.bid) && raw.bid >= PASS && raw.bid <= MAX_BID ? { type: "bid", bid: raw.bid } : null;
    case "trump":
      return isSuit(raw.suit) ? { type: "trump", suit: raw.suit } : null;
    case "play":
      return isCardId(raw.card) ? { type: "play", card: raw.card } : null;
    default:
      return null;
  }
}
