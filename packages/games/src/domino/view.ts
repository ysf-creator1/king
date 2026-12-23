/** Domino: taşlar, görüş, hamleler ve masa ayarları (docs/kurallar/domino.md). */
import { isIndex, isRecord, type BaseView, type RuleField } from "../core.js";

export interface DominoRules {
  /** Bu puana ulaşan kazanır. */
  readonly target: number;
  /** Oynayacak taşı olmayan desteden çeker (kapalıysa doğrudan pas). */
  readonly draw: boolean;
  /** 4 kişide karşılıklı oturanlar eş. */
  readonly partners: boolean;
}

export const DOMINO_FIELDS: readonly RuleField<DominoRules>[] = [
  { key: "target", kind: "choice", options: [50, 101, 151], fallback: 101 },
  { key: "draw", kind: "toggle", fallback: true },
  { key: "partners", kind: "toggle", fallback: false },
];

/** Taş kimliği: küçük uç × 7 + büyük uç (0–48; `[2|5]` = 19). */
export type DominoTile = number;
export const dominoEnds = (tile: DominoTile): readonly [number, number] => [Math.floor(tile / 7), tile % 7];
export const dominoTile = (a: number, b: number): DominoTile => Math.min(a, b) * 7 + Math.max(a, b);
export const isDouble = (tile: DominoTile): boolean => tile % 8 === 0;
export const tilePips = (tile: DominoTile): number => Math.floor(tile / 7) + (tile % 7);
export const pipSum = (tiles: readonly DominoTile[]): number => tiles.reduce((n, t) => n + tilePips(t), 0);

export const DOMINO_SET: readonly DominoTile[] = Array.from({ length: 49 }, (_, i) => i).filter((i) => Math.floor(i / 7) <= i % 7);
export const DOMINO_HAND = 7;

export type DominoEnd = "left" | "right";
export type DominoMove = { readonly type: "play"; readonly tile: DominoTile; readonly end: DominoEnd } | { readonly type: "draw" } | { readonly type: "pass" };

/** Yerdeki taş: `a` soldaki, `b` sağdaki ucu. */
export interface DominoPlaced {
  readonly tile: DominoTile;
  readonly a: number;
  readonly b: number;
  readonly seat: number;
}

export interface DominoView extends BaseView<DominoRules> {
  readonly hand: readonly DominoTile[];
  readonly counts: readonly number[];
  readonly stock: number;
  /** Soldan sağa zincir. */
  readonly chain: readonly DominoPlaced[];
  /** Zincirde ilk konan taşın yeri: ekran oradan iki yana büyütür. */
  readonly start: number;
  /** İlk elde açılması gereken taş (en büyük çift); yoksa null. */
  readonly opener: DominoTile | null;
  /** Pas geçtiği ya da çektiği için herkesin elinde olmadığını bildiği sayılar. */
  readonly lacks: readonly (readonly number[])[];
  /** El bitince herkesin kalan taşları; oyun sürerken null. */
  readonly shown: readonly (readonly DominoTile[])[] | null;
}

export type DominoPlay = Extract<DominoMove, { type: "play" }>;

/** `hand` ile oynanabilecekler. Zincir boşken uç önemsiz (`right`). */
export function dominoPlays(hand: readonly DominoTile[], chain: readonly DominoPlaced[], opener: DominoTile | null = null): DominoPlay[] {
  if (chain.length === 0) return hand.filter((t) => opener === null || t === opener).map((tile) => ({ type: "play", tile, end: "right" }));
  const left = chain[0]!.a;
  const right = chain.at(-1)!.b;
  return hand.flatMap((tile) => {
    const [a, b] = dominoEnds(tile);
    const out: DominoPlay[] = [];
    if (a === left || b === left) out.push({ type: "play", tile, end: "left" });
    // İki uç aynı sayıysa iki taraf da ayrı seçenektir (yer farkı); taş tek kez sayılmasın diye ikisi de döner.
    if (a === right || b === right) out.push({ type: "play", tile, end: "right" });
    return out;
  });
}

export const dominoTeams = (rules: DominoRules, players: number): boolean => rules.partners && players === 4;
/** `seat` ile aynı taraftakiler (kendisi dahil). */
export const dominoAllies = (rules: DominoRules, players: number, seat: number): number[] => (dominoTeams(rules, players) ? [seat, (seat + 2) % 4] : [seat]);

export function parseDominoMove(raw: unknown): DominoMove | null {
  if (!isRecord(raw)) return null;
  if (raw.type === "draw" || raw.type === "pass") return { type: raw.type };
  if (raw.type !== "play" || !isIndex(raw.tile, 49) || (raw.end !== "left" && raw.end !== "right")) return null;
  return { type: "play", tile: raw.tile, end: raw.end };
}
