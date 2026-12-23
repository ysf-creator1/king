/** Kastet: görüş, hamleler ve masa ayarları (docs/kurallar/kastet.md). */
import { isRecord, type BaseView, type RuleField } from "../core.js";
import { isTile } from "../tiles/tiles.js";
import { kastetMeld } from "./arrange.js";

export interface KastetRules {
  /** `solo`: herkes kendi adına; `partners`: 4 kişide karşılıklı oturanlar eş, puanları toplanır. */
  readonly mode: "solo" | "partners";
  /** Kaç el oynanır; sonunda en az puanı olan kazanır. */
  readonly rounds: number;
}

export const KASTET_FIELDS: readonly RuleField<KastetRules>[] = [
  { key: "mode", kind: "choice", options: ["solo", "partners"], fallback: "solo" },
  { key: "rounds", kind: "number", min: 1, max: 99, fallback: 5, presets: [3, 5, 11] },
];

export const KASTET_HAND = 14;
/** Elde bu kadar taş varken çekilmez: ya yere taş konur ya pas. */
export const KASTET_FULL = 22;
/** Yerdeki per sayısı en çok bu kadar olur. */
export const KASTET_AREAS = 26;
/** Eli bitirenin yazdığı. */
export const KASTET_FINISH = -50;

export type KastetMove =
  /** Yerin yeni hâli: yerdeki bütün taşlar ve elden en az bir taş. */
  | { readonly type: "lay"; readonly groups: readonly (readonly number[])[] }
  | { readonly type: "draw" }
  | { readonly type: "pass" };

export interface KastetGroup {
  readonly id: number;
  readonly tiles: readonly number[];
}

export interface KastetView extends BaseView<KastetRules> {
  readonly hand: readonly number[];
  readonly handCounts: readonly number[];
  readonly indicator: number;
  /** Okeyin türü (0–51). */
  readonly okey: number;
  readonly pileCount: number;
  readonly table: readonly KastetGroup[];
  /** Son hamlede yere inen taşlar ve indiren. */
  readonly laid: { readonly seat: number; readonly tiles: readonly number[] } | null;
  /** Son çektiğim taş (sıra bana dönene kadar işaretli). */
  readonly drawn: number | null;
  /** Yalnız el bitince: herkesin elinde kalan. */
  readonly hands: readonly (readonly number[])[] | null;
}

export const kastetPartners = (rules: KastetRules, players: number): boolean => rules.mode === "partners" && players === 4;
export const canDrawKastet = (view: Pick<KastetView, "hand" | "pileCount">): boolean => view.pileCount > 0 && view.hand.length < KASTET_FULL;

/** Yeni diziliş neden olmaz: bozuk per, eksik taş, elden taş konmamış ya da yer dolu. Olur ise null. */
export function kastetProblem(table: readonly KastetGroup[], hand: readonly number[], groups: readonly (readonly number[])[], okey: number): "meld" | "missing" | "none" | "full" | null {
  const down = groups.flat();
  const set = new Set(down);
  if (set.size !== down.length) return "missing";
  const before = table.flatMap((g) => g.tiles);
  if (before.some((t) => !set.has(t))) return "missing";
  const known = new Set([...before, ...hand]);
  if (down.some((t) => !known.has(t))) return "missing";
  if (down.length === before.length) return "none";
  if (groups.length > KASTET_AREAS) return "full";
  return groups.every((g) => kastetMeld(g, okey) !== null) ? null : "meld";
}

export function parseKastetMove(raw: unknown): KastetMove | null {
  if (!isRecord(raw)) return null;
  if (raw.type === "draw" || raw.type === "pass") return { type: raw.type };
  if (raw.type !== "lay" || !Array.isArray(raw.groups) || raw.groups.length > KASTET_AREAS) return null;
  const groups = raw.groups as unknown[];
  if (!groups.every((g): g is number[] => Array.isArray(g) && g.length <= 13 && g.every(isTile))) return null;
  return { type: "lay", groups: groups.map((g) => [...g]) };
}
