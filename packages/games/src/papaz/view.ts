/** Papaz Kimde: görüş ve hamleler. Destede tek papaz kalır; elinde papaz kalan kaybeder. */
import { isIndex, isRecord, type BaseView, type RuleField } from "../core.js";
import { rankOf, type CardId } from "../cards/tricks.js";

export interface PapazRules {
  /** Kaç el oynanır; en az papaz kalan kazanır. */
  readonly rounds: number;
}

export const PAPAZ_FIELDS: readonly RuleField<PapazRules>[] = [{ key: "rounds", kind: "choice", options: [1, 3, 5], fallback: 3 }];

/** Oyundaki tek papaz. */
export const PAPAZ: CardId = "S13";

/** Komşunun elinden `index`. kartı (kapalı, sırası her çekişte karışır) çeker. */
export type PapazMove = { readonly type: "draw"; readonly index: number };

export interface LastDraw {
  readonly from: number;
  readonly to: number;
  /** Eşini bulup indirdiyse kartın sayısı. */
  readonly pair: number | null;
  /** Ortaya açık atılan çift: önce çekilen kart, sonra elindeki eşi (herkes görür; eski kayıtlarda yok). */
  readonly paired?: readonly CardId[] | null;
}

export interface PapazView extends BaseView<PapazRules> {
  readonly hand: readonly CardId[];
  readonly handCounts: readonly number[];
  /** Sırası gelenin kart çekeceği oyuncu. */
  readonly target: number | null;
  /** Bu elde ilk çeken (eski kayıtta yok). */
  readonly starter: number | null;
  /** Elini bitirip çıkanlar, çıkış sırasıyla. */
  readonly out: readonly number[];
  readonly lastDraw: LastDraw | null;
  /** Bu turda benden çekilen kart (yalnız bana). */
  readonly lost: CardId | null;
  /** Bu turda çektiğim kart (yalnız bana). */
  readonly got: CardId | null;
}

/** Elden çiftleri atar: aynı sayıdan ikişer. */
export function withoutPairs(hand: readonly CardId[]): CardId[] {
  const byRank = new Map<number, CardId[]>();
  for (const card of hand) byRank.set(rankOf(card), [...(byRank.get(rankOf(card)) ?? []), card]);
  return [...byRank.values()].flatMap((cards) => (cards.length % 2 === 1 ? [cards[0]!] : []));
}

export function parsePapazMove(raw: unknown): PapazMove | null {
  return isRecord(raw) && raw.type === "draw" && isIndex(raw.index, 26) ? { type: "draw", index: raw.index } : null;
}
