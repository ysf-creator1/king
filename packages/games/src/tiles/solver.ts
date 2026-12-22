/**
 * El çözücü: taşları perlere (seri: aynı renk ardışık; küt: aynı sayı, farklı renk) ayırmanın en
 * iyi yolu. Bitiş denetimi, "Seri diz", 101'de el açma ve yapay zekâ bunu kullanır.
 *
 * Yöntem: sıralı taşların en küçüğü ya dışarıda kalır ya da onu içeren bir pere girer; kalan taşlar
 * bit maskesiyle hatırlanır. Altı ve daha uzun seriler 3–5'lik serilere bölünebildiği için yalnız
 * onlar denenir. Aynı iki taştan hep ilki alınır ve gerçek taş varken okey harcanmaz: ikisi de
 * sonucu değiştirmez, arananı azaltır.
 */
import { WILD, colorOfKind, faceOf, kindFrom, numberOfKind, type Meld } from "./tiles.js";

export interface Solution {
  readonly melds: readonly Meld[];
  readonly rest: readonly number[];
  /** Perlerdeki taşların toplam değeri (`goal`e göre). */
  readonly value: number;
}

/**
 * `tiles`: en çok taş perde olsun. `points`: perlerin sayı toplamı en büyük olsun (101).
 * `penalty`: elde kalanın cezası en az olsun (Perişan): gerçek taş sayısı kadar, okey her yerde
 * okeyin sayısı kadar değer taşır (`points`te okey tuttuğu taşın sayısını sayar).
 */
export type Goal = "tiles" | "points" | "penalty";

interface Choice {
  readonly value: number;
  /** Kullanılan gerçek taşlar (bit maskesi) ve okey sayısı. */
  readonly mask: number;
  readonly wilds: number;
  /** Perin yüzleri sırasıyla; `-1 − kind`: o yüzü okey tutuyor. */
  readonly meld: readonly number[] | null;
  readonly run: boolean;
}

const SKIP_VALUE = 0;

/** Bir durumda (kullanılan taşlar + kalan okey) en iyi seçim ve aynı değerdeki öteki seçimler (ilki en iyisi). */
interface Entry {
  readonly value: number;
  readonly choices: readonly Choice[];
}

interface Search {
  readonly value: number;
  readonly startWilds: number;
  readonly full: number;
  readonly entry: (used: number, wilds: number) => Entry;
  readonly build: (path: readonly Choice[]) => Solution;
}

function search(tiles: readonly number[], okey: number, goal: Goal, wrap: boolean): Search {
  const top = wrap ? 14 : 13;
  const wildTiles = tiles.filter((t) => faceOf(t, okey) === WILD);
  const real = tiles.filter((t) => faceOf(t, okey) !== WILD).sort((a, b) => faceOf(a, okey) - faceOf(b, okey) || a - b);
  const faces = real.map((t) => faceOf(t, okey));
  const n = real.length;
  /** Türün sıralı dizideki ilk yeri ve adedi. */
  const first = new Int8Array(52).fill(-1);
  const count = new Int8Array(52);
  faces.forEach((f, i) => {
    if (first[f] === -1) first[f] = i;
    count[f]!++;
  });
  const worth = (kind: number) => (goal === "tiles" ? 1 : numberOfKind(kind));
  /** Okeyin perde tuttuğu yerin değeri. */
  const wildWorth = (kind: number) => (goal === "penalty" ? numberOfKind(okey) : worth(kind));
  const full = 2 ** n - 1;
  const memo = new Map<number, Entry>();

  /** Türden kullanılmamış bir taş; yoksa −1. */
  const free = (used: number, kind: number): number => {
    const at = first[kind]!;
    if (at === -1) return -1;
    for (let i = at; i < at + count[kind]!; i++) if ((used & (1 << i)) === 0) return i;
    return -1;
  };

  const go = (used: number, wilds: number): number => {
    if (used === full) return 0;
    const key = used * 3 + wilds;
    const known = memo.get(key);
    if (known !== undefined) return known.value;
    let i = 0;
    while (used & (1 << i)) i++;
    const face = faces[i]!;
    const color = colorOfKind(face);
    const number = numberOfKind(face);
    let best: Choice = { value: SKIP_VALUE + go(used | (1 << i), wilds), mask: 1 << i, wilds: 0, meld: null, run: false };
    let ties: Choice[] = [best];

    const consider = (mask: number, w: number, meld: number[], run: boolean, gain: number) => {
      const value = gain + go(used | mask, wilds - w);
      const choice = { value, mask, wilds: w, meld, run };
      if (value > best.value) ties = [choice];
      else if (value === best.value) ties.push(choice);
      // Eşitlikte okeyi elde tutan seçim (okey sonradan işe yarar).
      if (value > best.value || (value === best.value && best.meld !== null && w < best.wilds)) best = choice;
    };

    // Küt: bu taş en düşük renkli olanı; diğer renkler ya taş ya okey.
    const others: number[] = [];
    for (let c = color + 1; c < 4; c++) {
      const at = free(used, kindFrom(c, number));
      if (at >= 0) others.push(at);
    }
    for (let subset = 0; subset < 1 << others.length; subset++) {
      const picked = others.filter((_, k) => subset & (1 << k));
      for (let size = 3; size <= 4; size++) {
        const w = size - 1 - picked.length;
        if (w < 0 || w > wilds) continue;
        const usedColors = new Set([color, ...picked.map((k) => colorOfKind(faces[k]!))]);
        const spare = [0, 1, 2, 3].filter((c) => !usedColors.has(c)).slice(0, w);
        const mask = picked.reduce((m, k) => m | (1 << k), 1 << i);
        consider(mask, w, [face, ...picked.map((k) => faces[k]!), ...spare.map((c) => -1 - kindFrom(c, number))], false, (size - w) * worth(face) + w * wildWorth(face));
      }
    }

    // Seri: `start` konumundan başlar; bu taş serinin en küçük gerçek taşıdır (1 ise en büyük de olabilir).
    const tryRun = (start: number, own: number) => {
      let mask = 0;
      let w = 0;
      let gain = 0;
      const meld: number[] = [];
      for (let position = start; position <= top && meld.length < 5; position++) {
        const kind = kindFrom(color, position === 14 ? 1 : position);
        const at = position === own ? i : position < own && own !== 14 ? -1 : free(used | mask | (1 << i), kind);
        if (at >= 0) {
          mask |= 1 << at;
          meld.push(kind);
          gain += worth(kind);
        } else {
          if (++w > wilds) return;
          meld.push(-1 - kind);
          gain += wildWorth(kind);
        }
        if (meld.length >= 3 && position >= own) consider(mask, w, [...meld], true, gain);
      }
    };
    for (let start = Math.max(1, number - wilds); start <= number; start++) tryRun(start, number);
    if (wrap && number === 1) for (let start = 10; start <= 12; start++) tryRun(start, 14);

    memo.set(key, { value: best.value, choices: [best, ...ties.filter((c) => c !== best)] });
    return best.value;
  };

  const startWilds = Math.min(2, wildTiles.length);
  const value = go(0, startWilds);

  /** Seçimler sırasıyla uygulanınca çıkan çözüm. */
  const build = (path: readonly Choice[]): Solution => {
    const melds: Meld[] = [];
    const rest: number[] = [];
    const spareWilds = [...wildTiles];
    for (const choice of path) {
      if (choice.meld === null) {
        rest.push(...real.filter((_, i) => choice.mask & (1 << i)));
        continue;
      }
      const own = real.filter((_, i) => choice.mask & (1 << i));
      const tilesOf: number[] = [];
      const facesOf: number[] = [];
      for (const entry of choice.meld) {
        if (entry >= 0) {
          tilesOf.push(own.splice(own.findIndex((t) => faceOf(t, okey) === entry), 1)[0]!);
          facesOf.push(entry);
        } else {
          tilesOf.push(spareWilds.shift()!);
          facesOf.push(-1 - entry);
        }
      }
      melds.push({ type: choice.run ? "run" : "set", tiles: tilesOf, faces: facesOf });
    }
    return { melds, rest: [...rest, ...spareWilds], value };
  };

  return { value, startWilds, full, entry: (used, wilds) => memo.get(used * 3 + wilds)!, build };
}

/** `wrap`: 12-13-1 serisi olur mu (Okey'de olur, 101'de olmaz). */
export function solve(tiles: readonly number[], okey: number, goal: Goal = "tiles", wrap = true): Solution {
  const { startWilds, full, entry, build } = search(tiles, okey, goal, wrap);
  const path: Choice[] = [];
  let used = 0;
  let wilds = startWilds;
  while (used !== full) {
    const choice = entry(used, wilds).choices[0]!;
    path.push(choice);
    used |= choice.mask;
    wilds -= choice.wilds;
  }
  return build(path);
}

/**
 * Aynı değerdeki farklı dizilişler ("Seri diz"e her basışta sıradaki). İlki `solve` ile aynıdır.
 * Yalnız taşların gruplanışı farklı olanlar sayılır: okeyin serinin başında ya da sonunda durması aynı diziliştir.
 */
export function solveAll(tiles: readonly number[], okey: number, goal: Goal = "tiles", wrap = true, limit = 8): Solution[] {
  const { startWilds, full, entry, build } = search(tiles, okey, goal, wrap);
  const found = new Map<string, Solution>();
  let budget = 400;
  const walk = (used: number, wilds: number, path: Choice[]) => {
    if (found.size >= limit || budget <= 0) return;
    if (used === full) {
      budget--;
      const solution = build(path);
      const key = solution.melds
        .map((m) => m.tiles.map((t) => faceOf(t, okey)).sort((a, b) => a - b).join("."))
        .sort()
        .join("|");
      if (!found.has(key)) found.set(key, solution);
      return;
    }
    for (const choice of entry(used, wilds).choices) {
      path.push(choice);
      walk(used | choice.mask, wilds - choice.wilds, path);
      path.pop();
    }
  };
  walk(0, startWilds, []);
  return [...found.values()];
}

/** Çiftler: aynı taştan ikişer; okey tek kalan taşı tamamlar. */
export function solvePairs(tiles: readonly number[], okey: number): { pairs: readonly (readonly [number, number])[]; rest: readonly number[] } {
  const groups = new Map<number, number[]>();
  const wilds: number[] = [];
  for (const tile of tiles) {
    const face = faceOf(tile, okey);
    if (face === WILD) wilds.push(tile);
    else groups.set(face, [...(groups.get(face) ?? []), tile]);
  }
  const pairs: [number, number][] = [];
  const singles: number[] = [];
  for (const group of groups.values()) {
    while (group.length >= 2) pairs.push([group.shift()!, group.shift()!]);
    singles.push(...group);
  }
  // Okey en büyük teki tamamlar (101'de kalan taşın puanı azalsın); iki okey kalırsa kendi çifti olur.
  singles.sort((a, b) => numberOfKind(faceOf(b, okey)) - numberOfKind(faceOf(a, okey)));
  while (wilds.length > 0 && singles.length > 0) pairs.push([singles.shift()!, wilds.shift()!]);
  if (wilds.length === 2) pairs.push([wilds.shift()!, wilds.shift()!]);
  return { pairs, rest: [...singles, ...wilds] };
}
