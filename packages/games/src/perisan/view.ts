/** Perişan: görüş, hamleler, masa ayarları ve ceza hesabı (docs/kurallar/perisan.md). */
import { isRecord, type BaseView, type RuleField } from "../core.js";
import { finishGroups } from "../okey/view.js";
import { solve, solvePairs } from "../tiles/solver.js";
import { WILD, colorOfKind, faceOf, isTile, kindOf, numberOfKind } from "../tiles/tiles.js";

export interface PerisanRules {
  /** `solo`: herkes kendi adına; `partners`: karşılıklı oturanlar eş, puanları toplanır. */
  readonly mode: "solo" | "partners";
  /** Kaç el oynanır; sonunda en az puanı olan kazanır. */
  readonly rounds: number;
}

export const PERISAN_FIELDS: readonly RuleField<PerisanRules>[] = [
  { key: "mode", kind: "choice", options: ["solo", "partners"], fallback: "solo" },
  { key: "rounds", kind: "number", min: 1, max: 99, fallback: 11, presets: [5, 7, 11] },
];

/** Eli bitirenin aldığı (katlanmadan; okey atarak ya da çiftle bitince iki katı). */
export const FINISH_BONUS = 100;

/** Çifte giden oyuncunun cezası, renk çarpanından ve bitişin katından ayrı olarak bu kadar katlanır. */
export const PAIRS_FACTOR = 2;

/** Eli bitmiş (okey atmak ya da taş çekmek için dönen) oyuncunun cezası, çarpansız. */
export const READY_PENALTY = 1000;

export type PerisanMove =
  | { readonly type: "draw"; readonly from: "pile" | "left" }
  | { readonly type: "discard"; readonly tile: number }
  /** Taşı ortaya kapatıp bitirir: kalan 14 taş perlerden ya da yedi çiftten oluşmalı. */
  | { readonly type: "finish"; readonly tile: number }
  /** Göstergenin eşini gösterir (elde bir kez, kendi sırasında, her an). */
  | { readonly type: "show" };

export interface PerisanReveal {
  readonly seat: number;
  readonly groups: readonly (readonly number[])[];
  readonly discard: number;
}

/** El sonunda bir oyuncunun cezası: pere girmemiş taşlar ve toplamları (çarpılmadan). */
export interface PerisanPenalty {
  readonly tiles: readonly number[];
  readonly sum: number;
  /** Eli bitmişti ama açamadı: düz 1000 ceza. */
  readonly ready?: boolean;
  /** Çifte gidiyordu (en az kalan diziliş çiftlerle): cezası iki katı (`PAIRS_FACTOR`). */
  readonly pairs?: boolean;
}

export interface PerisanView extends BaseView<PerisanRules> {
  readonly step: "draw" | "discard";
  readonly hand: readonly number[];
  readonly handCounts: readonly number[];
  readonly indicator: number;
  /** Okeyin türü (0–51). */
  readonly okey: number;
  /** Ceza çarpanı: okey siyah ya da kırmızıysa 10, sarı ya da maviyse 5. */
  readonly multiplier: number;
  readonly pileCount: number;
  /** Her oyuncunun attığı ve hâlâ önünde duran taşlar; sonuncusu üstte. */
  readonly discards: readonly (readonly number[])[];
  /** Her oyuncunun solundan aldığı taşlar (herkes gördü). */
  readonly taken: readonly (readonly number[])[];
  /** Bu turda çekilen taş (yalnız kendi sıranda). */
  readonly drawn: number | null;
  /** Göstergeyi şu an gösterebilir miyim. */
  readonly canShow: boolean;
  /** Bu elde göstergeyi gösteren; yoksa null. */
  readonly shown: number | null;
  readonly reveal: PerisanReveal | null;
  /** Yalnız el bitince: her oyuncunun cezalı taşları (bitene ve eşine null). */
  readonly penalties: readonly (PerisanPenalty | null)[] | null;
  /** Yalnız el bitince: herkesin eli (bitenin eli açtığı perler hariç). */
  readonly hands: readonly (readonly number[])[] | null;
  /** Sayılan el sırası (0'dan); pat olan el tekrar oynandığı için sayılmaz. */
  readonly handNo: number;
}

export const isPartnerGame = (rules: PerisanRules): boolean => rules.mode === "partners";

/** Okey siyah ya da kırmızıysa 10, sarı ya da maviyse 5. */
export const multiplierFor = (okey: number): number => (colorOfKind(okey) >= 2 ? 10 : 5);

/** Göstergeyi gösterenin aldığı: siyah/kırmızıda 100, sarı/mavide 50. */
export const showBonusFor = (okey: number): number => multiplierFor(okey) * 10;

/** Taşın cezadaki değeri: sayısı; okey ve sahte okey okeyin sayısı kadar. */
export function tileValue(tile: number, okey: number): number {
  const face = faceOf(tile, okey);
  return numberOfKind(face === WILD ? okey : face);
}

const sumOf = (tiles: readonly number[], okey: number) => tiles.reduce((s, t) => s + tileValue(t, okey), 0);

/**
 * Pere girmemiş taşlar: elin en az ceza yazan dizilişi. Perlere göre (en çok sayı ya da en çok taş
 * pere girsin) ve çiftlere göre kalanlar denenir, toplamı en küçük olan alınır. Çiftlere göre
 * dizilişte açıkça daha az kalıyorsa oyuncu çifte gidiyor sayılır (`pairs`; eşitlikte per).
 */
export function penaltyOf(hand: readonly number[], okey: number): PerisanPenalty {
  const options = [solve(hand, okey, "penalty").rest, solve(hand, okey, "points").rest, solvePairs(hand, okey).rest];
  let best: PerisanPenalty | null = null;
  options.forEach((tiles, i) => {
    const sum = sumOf(tiles, okey);
    if (best === null || sum < best.sum) best = i === 2 ? { tiles: [...tiles], sum, pairs: true } : { tiles: [...tiles], sum };
  });
  return best!;
}

/** Cezanın sayı değeri, çifte gitme katıyla (renk çarpanı ve bitişin katı hariç). */
export const weightedSum = (penalty: PerisanPenalty): number => penalty.sum * (penalty.pairs ? PAIRS_FACTOR : 1);

/** Elden `tile` atılınca biter mi (perler ya da yedi çift). */
export const finishWith = (hand: readonly number[], tile: number, okey: number) => finishGroups(hand, tile, okey, true);

/** Hangi taşı atarak bitilebilir; okey atarak bitmek (2 kat) önce. */
export function perisanFinishingTiles(view: Pick<PerisanView, "hand" | "okey" | "step">): number[] {
  if (view.step !== "discard" || view.hand.length !== 15) return [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const tile of view.hand) {
    if (seen.has(kindOf(tile))) continue;
    seen.add(kindOf(tile));
    if (finishWith(view.hand, tile, view.okey)) out.push(tile);
  }
  return out.sort((a, b) => Number(kindOf(b) === view.okey) - Number(kindOf(a) === view.okey));
}

export function parsePerisanMove(raw: unknown): PerisanMove | null {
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
