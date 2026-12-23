/**
 * Türk daması: konum, yasal hamleler ve masa ayarları (docs/kurallar/dama.md). Gizli bilgi yoktur.
 *
 * Tahta 64 kare: `0` sol üst, `63` sağ alt; beyaz (`w`) altta başlar ve yukarı (küçük sayıya) yürür.
 * Kare değeri: 0 boş, 1 beyaz taş, 2 beyaz dama, −1 siyah taş, −2 siyah dama.
 */
import { isIndex, isRecord, type BaseView, type RuleField } from "../core.js";

export interface DamaRules {
  /** Maç kaç oyun: renkler her oyunda değişir. */
  readonly games: number;
}

export const DAMA_FIELDS: readonly RuleField<DamaRules>[] = [{ key: "games", kind: "choice", options: [1, 3, 5], fallback: 1 }];

/** Yapay zekâ aramada `Int8Array` kullanır (hızlı kopya); ikisi de okunur. */
export type DamaCells = ArrayLike<number>;
/** 1 beyaz, −1 siyah. */
export type DamaSide = 1 | -1;

/** Bir hamle: taşın uğradığı kareler; alıyorsa `taken` aldığı taşların kareleri (sırayla). */
export interface DamaStep {
  readonly path: readonly number[];
  readonly taken: readonly number[];
}

export type DamaMove = { readonly type: "move"; readonly path: readonly number[] } | { readonly type: "resign" };

export interface DamaView extends BaseView<DamaRules> {
  readonly board: readonly number[];
  /** Beyazla oynayan koltuk. */
  readonly white: number;
  /** Son hamle (iki tarafın da): tahtada işaretlenir, taş kayar. */
  readonly last: (DamaStep & { readonly seat: number }) | null;
  /** Alış olmadan ve taş yürümeden geçen yarım hamle; `DAMA_QUIET_LIMIT` olunca berabere. */
  readonly quiet: number;
  /** Bu konum kaçıncı kez geldi (3 olunca berabere). */
  readonly repeats: number;
}

/** Alış ya da taş yürüyüşü olmadan bu kadar yarım hamle geçerse berabere (iki tarafa yirmişer hamle). */
export const DAMA_QUIET_LIMIT = 40;

/** Yönler: yukarı, aşağı, sol, sağ. */
const DIRS = [-8, 8, -1, 1] as const;

const inBoard = (from: number, dir: number): boolean => {
  if (dir === 1) return from % 8 !== 7;
  if (dir === -1) return from % 8 !== 0;
  return dir === -8 ? from >= 8 : from < 56;
};

export const damaSideOf = (view: Pick<DamaView, "white">, seat: number): DamaSide => (seat === view.white ? 1 : -1);
export const isDama = (piece: number): boolean => piece === 2 || piece === -2;

/** Başlangıç: ikinci ve üçüncü sıralar dolu, arka sıra boş. */
export function startDama(): number[] {
  return Array.from({ length: 64 }, (_, i) => (i >= 8 && i < 24 ? -1 : i >= 40 && i < 56 ? 1 : 0));
}

const promotes = (at: number, side: DamaSide): boolean => (side === 1 ? at < 8 : at >= 56);

/** Alma zincirinin bir adımı: `over` alınan taş, `to` inilen kare. */
function jumps(board: DamaCells, at: number, piece: number, lastDir: number): { over: number; to: number; dir: number }[] {
  const side = piece > 0 ? 1 : -1;
  const out: { over: number; to: number; dir: number }[] = [];
  for (const dir of DIRS) {
    if (!isDama(piece)) {
      // Taş geri alamaz.
      if (dir === 8 * side) continue;
      if (!inBoard(at, dir)) continue;
      const over = at + dir;
      if (board[over]! * side >= 0 || !inBoard(over, dir)) continue;
      const to = over + dir;
      if (board[to] === 0) out.push({ over, to, dir });
      continue;
    }
    // Dama iki alış arasında geldiği yöne tam geri dönemez.
    if (dir === -lastDir) continue;
    let over = at;
    while (inBoard(over, dir)) {
      over += dir;
      if (board[over] !== 0) break;
    }
    if (over === at || board[over]! * side >= 0) continue;
    let to = over;
    while (inBoard(to, dir)) {
      to += dir;
      if (board[to] !== 0) break;
      out.push({ over, to, dir });
    }
  }
  return out;
}

/** Bu taşın alışı var mı (liste kurmadan; aramanın en sık adımı). */
function canJump(board: DamaCells, at: number, piece: number, side: DamaSide): boolean {
  if (isDama(piece)) return jumps(board, at, piece, 0).length > 0;
  const col = at & 7;
  if (col > 1 && board[at - 1]! * side < 0 && board[at - 2] === 0) return true;
  if (col < 6 && board[at + 1]! * side < 0 && board[at + 2] === 0) return true;
  const ahead = at - 16 * side;
  return ahead >= 0 && ahead < 64 && board[at - 8 * side]! * side < 0 && board[ahead] === 0;
}

/** Bütün alışlar; yalnız en çok taş alanlar döner (zorunlu). */
function captures(board: DamaCells, side: DamaSide): DamaStep[] {
  let best = 1;
  let out: DamaStep[] = [];
  // Kopya yalnız alış varsa gerekir (konumların çoğunda yok).
  let work = board as number[];
  const walk = (at: number, piece: number, dir: number, path: number[], taken: number[]) => {
    let more = false;
    for (const jump of jumps(work, at, piece, dir)) {
      more = true;
      // Alınan taş hemen kalkar: açtığı yoldan devam edilebilir.
      const gone = work[jump.over]!;
      work[jump.over] = 0;
      walk(jump.to, piece, jump.dir, [...path, jump.to], [...taken, jump.over]);
      work[jump.over] = gone;
    }
    if (more || taken.length < best) return;
    if (taken.length > best) {
      best = taken.length;
      out = [];
    }
    out.push({ path, taken });
  };
  for (let at = 0; at < 64; at++) {
    const piece = board[at]!;
    if (piece * side <= 0 || !canJump(board, at, piece, side)) continue;
    if (work === board) work = Array.from(board);
    work[at] = 0;
    walk(at, piece, 0, [at], []);
    work[at] = piece;
  }
  return out;
}

/** Sıradaki tarafın yasal hamleleri: alış varsa yalnız en çok alanlar. */
export function damaSteps(board: DamaCells, side: DamaSide): DamaStep[] {
  const takes = captures(board, side);
  if (takes.length > 0) return takes;
  const out: DamaStep[] = [];
  for (let at = 0; at < 64; at++) {
    const piece = board[at]!;
    if (piece * side <= 0) continue;
    for (const dir of DIRS) {
      if (!isDama(piece)) {
        if (dir !== 8 * side && inBoard(at, dir) && board[at + dir] === 0) out.push({ path: [at, at + dir], taken: [] });
        continue;
      }
      let to = at;
      while (inBoard(to, dir) && board[to + dir] === 0) {
        to += dir;
        out.push({ path: [at, to], taken: [] });
      }
    }
  }
  return out;
}

/** Hamleden sonraki tahta; son sıraya varan taş dama olur (hamlenin sonunda). */
export function applyDama(board: DamaCells, step: DamaStep): number[] {
  const next = Array.from(board);
  playDama(next, step);
  return next;
}

/** Hamleyi verilen tahtaya işler (yapay zekâ kendi kopyasında kullanır). */
export function playDama(next: { [at: number]: number }, step: DamaStep): void {
  const from = step.path[0]!;
  const to = step.path.at(-1)!;
  const piece = next[from]!;
  const side: DamaSide = piece > 0 ? 1 : -1;
  next[from] = 0;
  for (const at of step.taken) next[at] = 0;
  next[to] = !isDama(piece) && promotes(to, side) ? 2 * side : piece;
}

export const samePath = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** Tarafın kalan taş ve dama sayısı. */
export function damaCount(board: DamaCells, side: DamaSide): { men: number; kings: number } {
  let men = 0;
  let kings = 0;
  for (let at = 0; at < 64; at++) {
    const p = board[at]!;
    if (p === side) men++;
    else if (p === 2 * side) kings++;
  }
  return { men, kings };
}

export function parseDamaMove(raw: unknown): DamaMove | null {
  if (!isRecord(raw)) return null;
  if (raw.type === "resign") return { type: "resign" };
  if (raw.type !== "move" || !Array.isArray(raw.path) || raw.path.length < 2 || raw.path.length > 17) return null;
  const path = raw.path as unknown[];
  return path.every((x): x is number => isIndex(x, 64)) ? { type: "move", path } : null;
}
