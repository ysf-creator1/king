/**
 * Kastet yerleştirici: yerdeki bütün taşlar yerde kalmak şartıyla, elden seçilen ya da en çok taşı yere sığdıran
 * diziliş. Sayılar 1'den 13'e taranır; her renkte aynı anda en çok iki seri açıktır ve durumu uzunluklarıdır
 * (0, 1, 2, 3+), o sayıdan grup (3–4 farklı renk) da kurulabilir. Aynı duruma gelen yollardan en iyisi tutulur:
 * sonuç kesin en iyidir, tahmin yoktur.
 */
import { WILD, faceOf, numberOfKind, toMeld } from "../tiles/tiles.js";

export interface Arrangement {
  /** Yerin yeni hâli: her biri geçerli bir per. */
  readonly groups: readonly (readonly number[])[];
  /** Elden yere inenler. */
  readonly used: readonly number[];
}

/** Perin geçerli dizilişi (seri sırayla); geçersizse null. Kastet'te 12-13-1 olmaz. */
export const kastetMeld = (tiles: readonly number[], okey: number) => toMeld(tiles, okey, false);

interface Option {
  /** Serilere ve gruplara giden taş. */
  readonly r: number;
  readonly s: number;
  /** Elden kullanılan gerçek taş ve okey sayısı. */
  readonly hand: number;
  readonly wild: number;
}

interface Node {
  readonly value: number;
  readonly from: Node | null;
  readonly pick: Option | null;
}

/** İki serinin durumu tek sayıda: büyük × 4 + küçük. `r` taş konunca yeni durum; olmuyorsa −1. */
const NEXT: readonly (readonly number[])[] = Array.from({ length: 16 }, (_, code) => {
  const [a, b] = [code >> 2, code & 3];
  const ends = (x: number) => x === 0 || x === 3;
  const grow = (x: number) => Math.min(3, x + 1);
  const pack = (x: number, y: number) => Math.max(x, y) * 4 + Math.min(x, y);
  const none = ends(a) && ends(b) ? 0 : -1;
  let one = -1;
  if (!ends(b) && ends(a)) one = pack(grow(b), 0);
  else if (ends(b)) one = pack(grow(a), 0);
  return [none, one, pack(grow(a), grow(b))];
});

export interface ArrangeOptions {
  /** `must` taşları da yere inmek zorunda (oyuncunun seçtikleri). */
  readonly must?: readonly number[];
  /** Eldeki okeyi kullanmanın bedeli (puan); büyükse yalnız başka çare yoksa kullanılır. */
  readonly wildCost?: number;
}

/** En iyi diziliş; hiçbir diziliş yoksa null (yer geçerliyse ve `must` boşsa her zaman vardır). */
export function arrangeKastet(table: readonly number[], hand: readonly number[], okey: number, { must = [], wildCost = 0.5 }: ArrangeOptions = {}): Arrangement | null {
  const fixed = [...table, ...must];
  const free = hand.filter((t) => !must.includes(t));
  const count = (tiles: readonly number[]) => {
    const out = new Int8Array(52);
    for (const t of tiles) {
      const f = faceOf(t, okey);
      if (f !== WILD) out[f]!++;
    }
    return out;
  };
  const wildsOf = (tiles: readonly number[]) => tiles.filter((t) => faceOf(t, okey) === WILD);
  const need = count(fixed);
  const spare = count(free);
  const needWild = wildsOf(fixed).length;
  const allWild = needWild + wildsOf(free).length;

  // Anahtar: 0–15 dört rengin serileri, 16–17 kullanılan okey, 18–21 bu sayıda gruba giden taş, 22 aynı renkten iki tane var.
  let layer = new Map<number, Node>([[0, { value: 0, from: null, pick: null }]]);
  for (let n = 1; n <= 13; n++) {
    for (let c = 0; c < 4; c++) {
      const kind = c * 13 + n - 1;
      const shift = c * 4;
      const next = new Map<number, Node>();
      for (const [key, node] of layer) {
        const from = (key >> shift) & 15;
        const wilds = (key >> 16) & 3;
        const sum = (key >> 18) & 15;
        const rest = key & ~((15 << shift) | (3 << 16) | (15 << 18));
        for (let hand = 0; hand <= spare[kind]!; hand++)
          for (let wild = 0; wild <= allWild - wilds; wild++) {
            const total = need[kind]! + hand + wild;
            for (let r = Math.max(0, total - 2); r <= 2 && r <= total; r++) {
              const runs = NEXT[from]![r]!;
              if (runs < 0) continue;
              const s = total - r;
              const to = rest | (runs << shift) | ((wilds + wild) << 16) | ((sum + s) << 18) | (s === 2 ? 1 << 22 : 0);
              const value = node.value + hand * (20 + n);
              const known = next.get(to);
              if (known === undefined || value > known.value) next.set(to, { value, from: node, pick: { r, s, hand, wild } });
            }
          }
      }
      layer = next;
    }
    // Sayı bitti: grup 3–4 farklı renk (bir grup) ya da 6–8 taş (iki grup) olmalı.
    const next = new Map<number, Node>();
    for (const [key, node] of layer) {
      const sum = (key >> 18) & 15;
      if (!(sum === 0 || (sum >= 3 && sum <= 4 && key >> 22 === 0) || sum >= 6)) continue;
      const to = key & 0x3ffff;
      const known = next.get(to);
      if (known === undefined || node.value > known.value) next.set(to, node);
    }
    layer = next;
  }

  let best: Node | null = null;
  let bestValue = -Infinity;
  for (const [key, node] of layer) {
    const wilds = key >> 16;
    if (wilds < needWild) continue;
    let ok = true;
    for (let c = 0; c < 4; c++) if (![0, 12, 15].includes((key >> (c * 4)) & 15)) ok = false;
    const value = node.value - (wilds - needWild) * wildCost;
    if (ok && value > bestValue) {
      best = node;
      bestValue = value;
    }
  }
  if (best === null) return null;

  // Geri kurma: seçimler taşlara çevrilir. Önce yerdeki taşlar harcanır, okeyler kalan yerlere.
  const flat: Option[] = [];
  for (let node: Node = best; node.from !== null; node = node.from) flat.push(node.pick!);
  flat.reverse();
  const steps = Array.from({ length: 13 }, (_, i) => flat.slice(i * 4, i * 4 + 4));
  const stock = Array.from({ length: 52 }, () => [] as number[]);
  for (const t of [...fixed, ...free]) {
    const f = faceOf(t, okey);
    if (f !== WILD) stock[f]!.push(t);
  }
  const wildStock = [...wildsOf(fixed), ...wildsOf(free)];
  const groups: number[][] = [];
  const open: number[][][] = [[], [], [], []];
  steps.forEach((picks, i) => {
    const sets: number[][] = [];
    const sum = picks.reduce((x, o) => x + o.s, 0);
    if (sum > 0) sets.push([]);
    if (sum >= 6) sets.push([]);
    const singles: number[] = [];
    picks.forEach((o, c) => {
      const kind = c * 13 + i;
      const tiles = [...stock[kind]!.slice(0, need[kind]! + o.hand), ...wildStock.splice(0, o.wild)];
      const runs = open[c]!;
      if (o.r === 0) runs.length = 0;
      // Tek taş: yarım seri varsa o uzar, yoksa en uzunu; öbürü kapanır.
      if (o.r === 1 && runs.length === 2) runs.splice(runs[0]!.length < 3 ? 1 : 0, 1);
      while (runs.length < o.r) {
        const run: number[] = [];
        groups.push(run);
        runs.push(run);
      }
      for (const run of runs) run.push(tiles.pop()!);
      if (o.s === 2) sets.forEach((s) => s.push(tiles.pop()!));
      if (o.s === 1) singles.push(tiles.pop()!);
    });
    // Tek renkler ikilerden sonra: iki grup dengeli dolar.
    for (const tile of singles) sets.reduce((a, b) => (b.length < a.length ? b : a)).push(tile);
    groups.push(...sets);
  });
  const down = new Set(groups.flat());
  return { groups, used: hand.filter((t) => down.has(t)) };
}

const sumOfNumbers = (tiles: readonly number[], okey: number) =>
  tiles.reduce((n, t) => {
    const f = faceOf(t, okey);
    return n + numberOfKind(f === WILD ? okey : f);
  }, 0);
/** Elde kalanın cezası: taşların sayıları; okey ve sahte okey okeyin sayısı kadar. */
export const kastetPenalty = sumOfNumbers;

/**
 * Seçilen taşları en az karıştırarak yerleştirir: önce kendi başına per, sonra tek bir pere ekleme, olmazsa yeri
 * yeniden dizer. Yeni grupların listesi; olmuyorsa null.
 */
export function placeKastet(groups: readonly (readonly number[])[], chosen: readonly number[], okey: number): number[][] | null {
  if (chosen.length === 0) return null;
  const own = kastetMeld(chosen, okey);
  if (own) return [...groups.map((g) => [...g]), [...own.tiles]];
  for (let i = 0; i < groups.length; i++) {
    const added = kastetMeld([...groups[i]!, ...chosen], okey);
    if (added) return groups.map((g, k) => (k === i ? [...added.tiles] : [...g]));
  }
  // Taşlar ayrı ayrı perlere işliyorsa.
  let each: number[][] | null = groups.map((g) => [...g]);
  for (const tile of chosen) {
    const at: number = each.findIndex((g) => kastetMeld([...g, tile], okey) !== null);
    if (at < 0) {
      each = null;
      break;
    }
    each[at] = [...kastetMeld([...each[at]!, tile], okey)!.tiles];
  }
  if (each) return each;
  const full = arrangeKastet(groups.flat(), chosen, okey, { must: chosen });
  return full ? tidyKastet(groups, full.groups, okey) : null;
}

/** Yeni dizilişi eski yerlerine göre sıralar: en çok ortak taşı olan grup eski yerinde kalır, yeniler sona. */
export function tidyKastet(before: readonly (readonly number[])[], after: readonly (readonly number[])[], okey: number): number[][] {
  const left = after.map((g) => [...(kastetMeld(g, okey)?.tiles ?? g)]);
  const matched = matchKastet(before, left);
  const kept = before.flatMap((_, i) => {
    const at = matched.indexOf(i);
    return at < 0 ? [] : [left[at]!];
  });
  return [...kept, ...left.filter((_, k) => matched[k] === null)];
}

/** Her yeni grup için en çok ortak taşı olan eski grubun sırası (her eski grup bir kez); yoksa null. */
export function matchKastet(before: readonly (readonly number[])[], after: readonly (readonly number[])[]): (number | null)[] {
  const pairs = after.flatMap((g, k) => before.map((b, i) => ({ k, i, n: g.filter((t) => b.includes(t)).length }))).filter((p) => p.n > 0);
  pairs.sort((a, b) => b.n - a.n || a.i - b.i || a.k - b.k);
  const out: (number | null)[] = after.map(() => null);
  const taken = new Set<number>();
  for (const { k, i } of pairs)
    if (out[k] === null && !taken.has(i)) {
      out[k] = i;
      taken.add(i);
    }
  return out;
}
