/**
 * Istaka düzeni: satır satır yuvalar (`null` boş). Arada boşluk bırakılan taşlar ayrı grup sayılır.
 * Ekran durumu burada hesaplanır ki sınanabilsin; motor düzeni bilmez.
 */
import { solve, solveAll, solvePairs } from "./solver.js";
import { WILD, colorOfKind, faceOf, numberOfKind } from "./tiles.js";

export type Slots = readonly (number | null)[];

/** Pere girmeyen taşların sırası: önce renk renk, sonra (yeniden basınca) renkten bağımsız sayıya göre. */
const REST_ORDERS = ["color", "number"] as const;

function restOrder(okey: number, by: (typeof REST_ORDERS)[number]) {
  return (t: number) => {
    const face = faceOf(t, okey);
    if (face === WILD) return 1000;
    return by === "color" ? colorOfKind(face) * 20 + numberOfKind(face) : numberOfKind(face) * 4 + colorOfKind(face);
  };
}

/** `melds`: "Seri diz"; `pairs`: "Çift diz". */
export function arrangeRack(hand: readonly number[], okey: number, mode: "melds" | "pairs", rows: number, cols: number, goal: "tiles" | "points" = "tiles", wrap = true): (number | null)[] {
  const order = restOrder(okey, "color");
  const solution = mode === "melds" ? solve(hand, okey, goal, wrap) : solvePairs(hand, okey);
  const groups = "melds" in solution ? solution.melds.map((m) => [...m.tiles]) : solution.pairs.map((p) => [...p]);
  const rest = [...solution.rest].sort((a, b) => order(a) - order(b));
  return placeGroups(groups, rest, rows, cols);
}

/**
 * "Seri diz"in sırayla gösterdiği dizilişler: önce aynı değerdeki farklı per seçenekleri (kalanlar renk
 * sırasıyla), sonra aynıları kalanlar sayı sırasıyla. İlki `arrangeRack` ile aynıdır; aynı görünenler bir kez.
 */
export function rackVariants(hand: readonly number[], okey: number, rows: number, cols: number, goal: "tiles" | "points" = "tiles", wrap = true): (number | null)[][] {
  const solutions = solveAll(hand, okey, goal, wrap);
  const variants: (number | null)[][] = [];
  for (const by of REST_ORDERS) {
    const order = restOrder(okey, by);
    for (const solution of solutions) {
      const rest = [...solution.rest].sort((a, b) => order(a) - order(b));
      const slots = placeGroups(solution.melds.map((m) => [...m.tiles]), rest, rows, cols);
      if (!variants.some((v) => sameSlots(v, slots))) variants.push(slots);
    }
  }
  return variants;
}

/**
 * Düğmeye basınca yeni diziliş. "Çift diz" hep aynıdır; "Seri diz" ıstaka zaten bir seçenekte duruyorsa
 * sıradakine geçer (sonuncudan sonra başa döner), elle değiştirilmiş ıstakada ilk seçenekle başlar.
 */
export function rearrangeRack(current: Slots, hand: readonly number[], okey: number, mode: "melds" | "pairs", rows: number, cols: number, goal: "tiles" | "points" = "tiles", wrap = true): (number | null)[] {
  if (mode === "pairs") return arrangeRack(hand, okey, mode, rows, cols, goal, wrap);
  const variants = rackVariants(hand, okey, rows, cols, goal, wrap);
  const at = variants.findIndex((v) => sameSlots(v, current));
  return variants[(at + 1) % variants.length]!;
}

function sameSlots(a: Slots, b: Slots): boolean {
  return a.length === b.length && a.every((t, i) => t === b[i]);
}

/**
 * Bir satırda `length` taşlık boş yer: önce iki yanı da boş (ya da satır ucu) olan, yoksa herhangi bir yer.
 * Başı döner; yoksa -1. Seri iki satıra bölünmez.
 */
function freeRun(slots: readonly (number | null)[], cols: number, length: number): number {
  const empty = (i: number) => slots[i] === null;
  for (const spaced of [true, false]) {
    for (let row = 0; row * cols < slots.length; row++) {
      for (let c = 0; c + length <= cols; c++) {
        const i = row * cols + c;
        if (!Array.from({ length }, (_, k) => i + k).every(empty)) continue;
        if (spaced && !((c === 0 || empty(i - 1)) && (c + length === cols || empty(i + length)))) continue;
        return i;
      }
    }
  }
  return -1;
}

/** Sığmayan grupları bölmeden boş yerlere koyar; hiç yer yoksa taşları tek tek kalan yuvalara dağıtır. */
function placeLate(slots: (number | null)[], cols: number, late: readonly number[][], rest: readonly number[]): void {
  const loose = [...rest];
  for (const group of late) {
    const at = freeRun(slots, cols, group.length);
    if (at === -1) loose.unshift(...group);
    else group.forEach((t, i) => (slots[at + i] = t));
  }
  // Kalanlar sondan dizilir: perlerin yanına yapışmasın, altta sağda dursun.
  const open = slots.flatMap((s, i) => (s === null ? [i] : []));
  const spaced = open.filter((i) => i % cols === 0 || slots[i - 1] === null);
  const target = spaced.length >= loose.length ? spaced : open;
  const at = target.slice(target.length - loose.length);
  loose.forEach((t, i) => (slots[at[i]!] = t));
}

/** Grupları aralarında birer boşlukla dizer; sığmayan grup bölünmeden boş bir yere, en sonunda tek tek konur. */
function placeGroups(groups: readonly number[][], rest: readonly number[], rows: number, cols: number): (number | null)[] {
  const slots: (number | null)[] = Array.from({ length: rows * cols }, () => null);
  const free = Array.from({ length: rows }, (_, r) => ({ r, next: 0 }));
  const late: number[][] = [];
  // Uzun gruplar önce: satırlara daha iyi oturur.
  for (const group of [...groups].sort((a, b) => b.length - a.length)) {
    const row = free.find((f) => f.next + group.length <= cols);
    if (!row) {
      late.push(group);
      continue;
    }
    group.forEach((t, i) => (slots[row.r * cols + row.next + i] = t));
    row.next += group.length + 1;
  }
  placeLate(slots, cols, late, rest);
  return slots;
}

/**
 * Istaka biçimi değişince (telefon döndü: 3×10 ↔ 2×15) oyuncunun dizdiği gruplar sırasıyla ve bölünmeden
 * yeni ıstakaya taşınır.
 */
export function reflowRack(slots: Slots, fromCols: number, rows: number, cols: number): (number | null)[] {
  const next: (number | null)[] = Array.from({ length: rows * cols }, () => null);
  const late: number[][] = [];
  let row = 0;
  let col = 0;
  for (const group of rackGroups(slots, fromCols)) {
    if (group.length > cols) {
      late.push(group);
      continue;
    }
    if (col + group.length > cols) {
      row++;
      col = 0;
    }
    if (row >= rows) {
      late.push(group);
      continue;
    }
    group.forEach((t, i) => (next[row * cols + col + i] = t));
    col += group.length + 1;
  }
  placeLate(next, cols, late, []);
  return next;
}

/** El değişince düzeni korur: giden taş kalkar, yeni taş son boş yuvaya gelir. */
export function syncRack(slots: Slots, hand: readonly number[]): (number | null)[] {
  const held = new Set(hand);
  const next = slots.map((t) => (t !== null && held.has(t) ? t : null));
  for (const tile of hand) {
    if (next.includes(tile)) continue;
    const at = next.lastIndexOf(null);
    if (at === -1) next.push(tile);
    else next[at] = tile;
  }
  return next;
}

/** Taşı bir yuvaya taşır. Yuva doluysa o satırda en yakın boşluğa doğru kaydırır; boşluk yoksa yer değiştirir. */
export function moveOnRack(slots: Slots, from: number, to: number, cols: number): (number | null)[] {
  const next = [...slots];
  const tile = next[from];
  if (tile === null || tile === undefined || from === to) return next;
  next[from] = null;
  if (next[to] === null) {
    next[to] = tile;
    return next;
  }
  const rowStart = Math.floor(to / cols) * cols;
  const rowEnd = Math.min(next.length, rowStart + cols);
  let right = to;
  while (right < rowEnd && next[right] !== null) right++;
  let left = to;
  while (left >= rowStart && next[left] !== null) left--;
  const goRight = right < rowEnd && (left < rowStart || right - to <= to - left);
  if (goRight) {
    for (let i = right; i > to; i--) next[i] = next[i - 1]!;
  } else if (left >= rowStart) {
    for (let i = left; i < to; i++) next[i] = next[i + 1]!;
  } else {
    next[from] = next[to]!;
  }
  next[to] = tile;
  return next;
}

/** Istakadaki gruplar: aynı satırda yan yana duran taşlar. */
export function rackGroups(slots: Slots, cols: number): number[][] {
  const groups: number[][] = [];
  let current: number[] = [];
  slots.forEach((tile, i) => {
    if (i % cols === 0 || tile === null) {
      if (current.length > 0) groups.push(current);
      current = [];
    }
    if (tile !== null) current.push(tile);
  });
  if (current.length > 0) groups.push(current);
  return groups;
}
