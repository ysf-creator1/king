/** Pis Yedili: görüş, hamleler, yasal kartlar ve ceza puanı. */
import { isRecord, type BaseView, type RuleField } from "../core.js";
import { SUITS, isCardId, isSuit, rankOf, suitOf, type CardId, type Suit } from "../cards/tricks.js";

export interface PisYediliRules {
  readonly handSize: number;
  /** 7 atılınca sıradakinin çekeceği kart. */
  readonly sevenDraw: number;
  /** 7'ye 7 ile karşılık verilir, ceza büyür. */
  readonly stackSevens: boolean;
  /** 8 atılınca sıradaki pas geçer. */
  readonly eightSkips: boolean;
  /** Biri bu puanı geçince oyun biter; en az puanı olan kazanır. */
  readonly target: number;
}

export const PIS_YEDILI_FIELDS: readonly RuleField<PisYediliRules>[] = [
  { key: "handSize", kind: "choice", options: [5, 7], fallback: 7 },
  { key: "sevenDraw", kind: "choice", options: [2, 3], fallback: 3 },
  { key: "stackSevens", kind: "toggle", fallback: true },
  { key: "eightSkips", kind: "toggle", fallback: true },
  { key: "target", kind: "choice", options: [51, 101, 151], fallback: 101 },
];

export const JACK = 11;
export const SEVEN = 7;
export const EIGHT = 8;
export const TEN = 10;
export const ACE = 14;

export type PisYediliMove =
  /** Vale atan rengi seçer. `tek`: elinde bir kart bırakan "Tek" der; demezse o kartla bitiremez. */
  | { readonly type: "play"; readonly card: CardId; readonly suit?: Suit; readonly tek?: boolean }
  | { readonly type: "draw" }
  /** Çektiği kartı oynamadan sırayı bırakır. */
  | { readonly type: "pass" };

export interface PisYediliView extends BaseView<PisYediliRules> {
  readonly hand: readonly CardId[];
  readonly handCounts: readonly number[];
  readonly dealer: number;
  /** Oyunun yönü: 1 sağa (olağan), −1 sola. 10 atılınca değişir. */
  readonly dir: 1 | -1;
  /** Kim "Tek" dedi (tek kartı kalıp söyleyen); herkes duyar. */
  readonly said: readonly boolean[];
  readonly deckCount: number;
  readonly top: CardId;
  /** Oynanması gereken renk (vale atıldıysa seçilen). */
  readonly suit: Suit;
  /** Biriken 7 cezası: sıradaki bu kadar çeker. */
  readonly pending: number;
  /** Bu turda çekilen kart (yalnız çekene; oynayabilir ya da pas der). */
  readonly drawn: CardId | null;
  /** Herkesin gördüğü: kimin hangi renge karşılık veremeyip çektiği. */
  readonly lacking: readonly (readonly Suit[])[];
  /** Bu elde atılan kartlar (sayım için). */
  readonly discards: readonly CardId[];
  /** El bitince herkesin elde kalan kartları açılır (ceza sayımı); oyun sürerken null. */
  readonly revealed: readonly (readonly CardId[])[] | null;
}

export function canPlay(card: CardId, view: Pick<PisYediliView, "top" | "suit" | "pending" | "rules">): boolean {
  if (view.pending > 0) return view.rules.stackSevens && rankOf(card) === SEVEN;
  return rankOf(card) === JACK || suitOf(card) === view.suit || rankOf(card) === rankOf(view.top);
}

/** Tek kartım kaldı ama "Tek" demedim: onunla bitiremem, kart çekmeliyim. */
export const forgotTek = (view: Pick<PisYediliView, "hand" | "said" | "me">): boolean => view.hand.length === 1 && !view.said[view.me];

/** Sıradaki oyuncu, oyunun yönüne göre (`steps` −1: bir önceki). */
export const pisYediliNext = (view: Pick<PisYediliView, "players" | "dir">, seat: number, steps = 1): number => (((seat + view.dir * steps) % view.players) + view.players) % view.players;

export function playable(view: PisYediliView): CardId[] {
  if (view.phase !== "play" || view.turn !== view.me || forgotTek(view)) return [];
  if (view.drawn !== null) return canPlay(view.drawn, view) ? [view.drawn] : [];
  return view.hand.filter((c) => canPlay(c, view));
}

/** Elde kalan kartın cezası: as 11, vale 25, papaz ve kız 10, diğerleri üstündeki sayı. */
export function penalty(card: CardId): number {
  const rank = rankOf(card);
  if (rank === 14) return 11;
  if (rank === JACK) return 25;
  if (rank > 10) return 10;
  return rank;
}

export function parsePisYediliMove(raw: unknown): PisYediliMove | null {
  if (!isRecord(raw)) return null;
  if (raw.type === "draw" || raw.type === "pass") return { type: raw.type };
  if (raw.type !== "play" || !isCardId(raw.card)) return null;
  if (raw.suit !== undefined && !isSuit(raw.suit)) return null;
  if (raw.tek !== undefined && typeof raw.tek !== "boolean") return null;
  return { type: "play", card: raw.card, ...(raw.suit === undefined ? {} : { suit: raw.suit }), ...(raw.tek === undefined ? {} : { tek: raw.tek }) };
}

export { SUITS };
