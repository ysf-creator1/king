/**
 * Istaka düzeni: satır satır yuvalar (`null` boş). Arada boşluk bırakılan taşlar ayrı grup sayılır.
 * Ekran durumu burada hesaplanır ki sınanabilsin; motor düzeni bilmez.
 */
import { solve, solvePairs } from "./solver.js";
import { WILD, colorOfKind, faceOf, numberOfKind } from "./tiles.js";

export type Slots = readonly (number | null)[];

/** `melds`: "Seri diz"; `pairs`: "Çift diz". */
export function arrangeRack(hand: readonly number[], okey: number, mode: "melds" | "pairs", rows: number, cols: number, goal: "tiles" | "points" = "tiles", wrap = true): (number | null)[] {
  const order = (t: number) => {
    const face = faceOf(t, okey);
    return face === WILD ? 1000 : colorOfKind(face) * 20 + numberOfKind(face);
  };
  const solution = mode === "melds" ? solve(hand, okey, goal, wrap) : solvePairs(hand, okey);
  const groups = "melds" in solution ? solution.melds.map((m) => [...m.tiles]) : solution.pairs.map((p) => [...p]);
  const rest = [...solution.rest].sort((a, b) => order(a) - order(b));
  return placeGroups(groups, rest, rows, cols);
}

/** Grupları aralarında birer boşlukla dizer; sığmazsa boşlukları azaltır, en sonunda art arda koyar. */
function placeGroups(groups: readonly number[][], rest: readonly number[], rows: number, cols: number): (number | null)[] {
  const slots: (number | null)[] = Array.from({ length: rows * cols }, () => null);
  const free = Array.from({ length: rows }, (_, r) => ({ r, next: 0 }));
  const late: number[] = [];
  // Uzun gruplar önce: satırlara daha iyi oturur.
  for (const group of [...groups].sort((a, b) => b.length - a.length)) {
    const row = free.find((f) => f.next + group.length <= cols);
    if (!row) {
      late.push(...group);
      continue;
    }
    group.forEach((t, i) => (slots[row.r * cols + row.next + i] = t));
    row.next += group.length + 1;
  }
  // Kalanlar sondan dizilir: perlerin yanına yapışmasın, altta sağda dursun.
  const loose = [...late, ...rest];
  const open = slots.flatMap((s, i) => (s === null ? [i] : []));
  const spaced = open.filter((i) => i % cols === 0 || slots[i - 1] === null);
  const target = spaced.length >= loose.length ? spaced : open;
  const at = target.slice(target.length - loose.length);
  loose.forEach((t, i) => (slots[at[i]!] = t));
  return slots;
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
