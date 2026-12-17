/**
 * Okey taşları: 4 renk × 1–13, her birinden iki tane, artı iki sahte okey = 106 taş.
 *
 * Taş kimliği 0–105: `id % 53` türü (renk × 13 + sayı − 1; 52 sahte okey), `id / 53` hangi eşi
 * olduğu. Elin okeyi belli olunca taşın "yüzü" çıkar: okey her taşın yerine geçer (`WILD`), sahte
 * okey ise okeyin kendi değeri yerine oynanır.
 */
export const COLORS = ["yellow", "blue", "black", "red"] as const;
export type TileColor = (typeof COLORS)[number];

export const TILE_COUNT = 106;
export const KINDS = 53;
export const FAKE = 52;
/** Okey taşının yüzü: istenen taşın yerine geçer. */
export const WILD = -1;

export const kindOf = (tile: number): number => tile % KINDS;
export const colorOfKind = (kind: number): number => Math.floor(kind / 13);
export const numberOfKind = (kind: number): number => (kind % 13) + 1;
export const kindFrom = (color: number, number: number): number => color * 13 + number - 1;

export const isTile = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < TILE_COUNT;

/** Göstergenin bir fazlası okeydir (13'ten sonra 1). */
export function okeyFor(indicator: number): number {
  const kind = kindOf(indicator);
  return kindFrom(colorOfKind(kind), (numberOfKind(kind) % 13) + 1);
}

/** Taşın oyundaki yüzü: `WILD` ya da 0–51 arası tür. */
export function faceOf(tile: number, okey: number): number {
  const kind = kindOf(tile);
  if (kind === okey) return WILD;
  return kind === FAKE ? okey : kind;
}

export interface Meld {
  readonly type: "run" | "set";
  /** Taşlar sırasıyla; okeyler yerini tuttukları taşın yerinde. */
  readonly tiles: readonly number[];
  /** Her taşın temsil ettiği tür. */
  readonly faces: readonly number[];
}

/** Perin puanı: temsil edilen sayıların toplamı (12-13-1'de 1, bir puandır). */
export function meldPoints(meld: Meld): number {
  return meld.faces.reduce((sum, face) => sum + numberOfKind(face), 0);
}

/** Seri konumu 1–14: 14, 13'ün üstüne konan 1'dir. */
const runKind = (color: number, position: number): number => kindFrom(color, position === 14 ? 1 : position);

/**
 * Verilen taşlar tek bir per oluşturuyor mu. Verilen sıraya uyan seri önce denenir (okey
 * oyuncunun koyduğu yerde sayılır; `wrap`: 12-13-1 olur mu); olmazsa taşlar sıralanır ve okeyler en çok puan verecek yere konur.
 */
export function toMeld(tiles: readonly number[], okey: number, wrap = true): Meld | null {
  if (tiles.length < 3) return null;
  const top = wrap ? 14 : 13;
  return orderedRun(tiles, okey, top) ?? orderedRun([...tiles].reverse(), okey, top) ?? sortedRun(tiles, okey, top) ?? toSet(tiles, okey);
}

function orderedRun(tiles: readonly number[], okey: number, top: number): Meld | null {
  if (tiles.length > 13) return null;
  const faces = tiles.map((t) => faceOf(t, okey));
  const at = faces.findIndex((f) => f !== WILD);
  if (at === -1) return null;
  const color = colorOfKind(faces[at]!);
  const starts = numberOfKind(faces[at]!) === 1 ? [1 - at, 14 - at] : [numberOfKind(faces[at]!) - at];
  for (const start of starts) {
    if (start < 1 || start + tiles.length - 1 > top) continue;
    const kinds = tiles.map((_, i) => runKind(color, start + i));
    if (faces.every((f, i) => f === WILD || f === kinds[i])) return { type: "run", tiles: [...tiles], faces: kinds };
  }
  return null;
}

function sortedRun(tiles: readonly number[], okey: number, top: number): Meld | null {
  const wild = tiles.filter((t) => faceOf(t, okey) === WILD);
  const real = tiles.filter((t) => faceOf(t, okey) !== WILD);
  if (real.length === 0 || tiles.length > 13) return null;
  const color = colorOfKind(faceOf(real[0]!, okey));
  let best: Meld | null = null;
  for (let start = 1; start + tiles.length - 1 <= top; start++) {
    const slots = tiles.map((_, i) => runKind(color, start + i));
    const rest = [...real];
    const free = [...wild];
    const placed: number[] = [];
    for (const kind of slots) {
      const i = rest.findIndex((t) => faceOf(t, okey) === kind);
      if (i >= 0) placed.push(rest.splice(i, 1)[0]!);
      else if (free.length > 0) placed.push(free.shift()!);
      else break;
    }
    if (placed.length !== tiles.length || rest.length > 0) continue;
    const meld: Meld = { type: "run", tiles: placed, faces: slots };
    if (best === null || meldPoints(meld) > meldPoints(best)) best = meld;
  }
  return best;
}

function toSet(tiles: readonly number[], okey: number): Meld | null {
  if (tiles.length > 4) return null;
  const real = tiles.map((t) => faceOf(t, okey)).filter((f) => f !== WILD);
  if (real.length === 0) return null;
  const number = numberOfKind(real[0]!);
  const used = new Set(real.map(colorOfKind));
  if (used.size !== real.length || real.some((f) => numberOfKind(f) !== number)) return null;
  const spare = [0, 1, 2, 3].filter((c) => !used.has(c));
  const faces = tiles.map((t) => {
    const face = faceOf(t, okey);
    return face === WILD ? kindFrom(spare.shift()!, number) : face;
  });
  return { type: "set", tiles: [...tiles], faces };
}

/** Iki taş aynı mı (çift): okey her taşla çift olur. */
export function isPair(a: number, b: number, okey: number): boolean {
  const [x, y] = [faceOf(a, okey), faceOf(b, okey)];
  return x === y || x === WILD || y === WILD;
}
