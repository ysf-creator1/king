/** Okey: görüş, hamleler ve görüşten çıkarılabilen her şey. Yapay zekâ ve ekran yalnız bunu görür. */
import { isRecord, type BaseView, type RuleField } from "../core.js";
import { solve, solvePairs } from "../tiles/solver.js";
import { isTile, kindOf } from "../tiles/tiles.js";

export interface OkeyRules {
  /** Herkes bu puandan düşer; biri 0'a inince oyun biter. */
  readonly startPoints: number;
  /** Göstergenin eşi elindeyse ilk turunda gösterip diğerlerinden 1 düşürür. */
  readonly showIndicator: boolean;
  /** Yedi çiftle bitmek serbest. */
  readonly pairsFinish: boolean;
  /** Okey atarak bitince (ya da çift bitince) puan ikiye katlanır. */
  readonly doubleFinish: boolean;
}

export const OKEY_FIELDS: readonly RuleField<OkeyRules>[] = [
  { key: "startPoints", kind: "choice", options: [10, 15, 20, 30], fallback: 20 },
  { key: "showIndicator", kind: "toggle", fallback: true },
  { key: "pairsFinish", kind: "toggle", fallback: true },
  { key: "doubleFinish", kind: "toggle", fallback: true },
];

export type OkeyMove =
  | { readonly type: "draw"; readonly from: "pile" | "left" }
  | { readonly type: "discard"; readonly tile: number }
  /** Taşı ortaya kapatıp bitirir: kalan 14 taş perlerden ya da yedi çiftten oluşmalı. */
  | { readonly type: "finish"; readonly tile: number }
  /** Göstergenin eşini gösterir. */
  | { readonly type: "show" };

export interface OkeyReveal {
  readonly seat: number;
  readonly groups: readonly (readonly number[])[];
  readonly discard: number;
}

export interface OkeyView extends BaseView<OkeyRules> {
  readonly step: "draw" | "discard";
  readonly hand: readonly number[];
  readonly handCounts: readonly number[];
  readonly indicator: number;
  /** Okeyin türü (0–51). */
  readonly okey: number;
  readonly pileCount: number;
  /** Her oyuncunun attığı ve hâlâ önünde duran taşlar; sonuncusu üstte. */
  readonly discards: readonly (readonly number[])[];
  /** Her oyuncunun solundan aldığı taşlar (herkes gördü). */
  readonly taken: readonly (readonly number[])[];
  /** Bu turda çekilen taş (yalnız kendi sıranda). */
  readonly drawn: number | null;
  /** Göstergeyi şu an gösterebilir miyim. */
  readonly canShow: boolean;
  readonly reveal: OkeyReveal | null;
}

/**
 * Elden `tile` atılınca kalan 14 taş biter mi: (izinliyse) yedi çift, yoksa perler. El iki türlü de
 * bitiyorsa (çift seri: 1-2-3-4 ×2...) değeri yüksek olan çift bitiş sayılır; usta da öyle açar.
 */
export function finishGroups(hand: readonly number[], tile: number, okey: number, pairsAllowed: boolean): { pairs: boolean; groups: number[][] } | null {
  const rest = hand.filter((t) => t !== tile);
  if (rest.length !== 14 || rest.length === hand.length) return null;
  if (pairsAllowed) {
    const pairs = solvePairs(rest, okey);
    if (pairs.pairs.length === 7) return { pairs: true, groups: pairs.pairs.map((p) => [...p]) };
  }
  const melds = solve(rest, okey);
  if (melds.rest.length === 0) return { pairs: false, groups: melds.melds.map((m) => [...m.tiles]) };
  return null;
}

/** Hangi taşı atarak bitilebilir; okey atarak bitmek varsa (daha değerli) önce o. */
export function finishingTiles(view: Pick<OkeyView, "hand" | "okey" | "rules" | "step">): number[] {
  if (view.step !== "discard" || view.hand.length !== 15) return [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const tile of view.hand) {
    if (seen.has(kindOf(tile))) continue;
    seen.add(kindOf(tile));
    if (finishGroups(view.hand, tile, view.okey, view.rules.pairsFinish)) out.push(tile);
  }
  return out.sort((a, b) => Number(kindOf(b) === view.okey) - Number(kindOf(a) === view.okey));
}

/** Solumdaki oyuncunun attığı, alabileceğim taş. */
export function leftTile(view: Pick<OkeyView, "me" | "players" | "discards">): number | null {
  return view.discards[(view.me + view.players - 1) % view.players]!.at(-1) ?? null;
}

export function parseOkeyMove(raw: unknown): OkeyMove | null {
  if (!isRecord(raw)) return null;
  switch (raw.type) {
    case "draw":
      return raw.from === "pile" || raw.from === "left" ? { type: "draw", from: raw.from } : null;
    case "discard":
    case "finish":
      return isTile(raw.tile) ? { type: raw.type, tile: raw.tile } : null;
    case "show":
      return { type: "show" };
    default:
      return null;
  }
}
