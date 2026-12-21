import { createRandom } from "@king/engine";
import { describe, expect, it } from "vitest";
import { arrangeRack, moveOnRack, rackGroups, rackVariants, rearrangeRack, reflowRack, syncRack } from "../src/tiles/rack";
import { solve, solveAll } from "../src/tiles/solver";
import { TILE_COUNT, kindFrom, toMeld } from "../src/tiles/tiles";

const OKEY = kindFrom(3, 7);
const deal = (n: number, random: () => number) => {
  const pool = Array.from({ length: TILE_COUNT }, (_, i) => i);
  return Array.from({ length: n }, () => pool.splice(Math.floor(random() * pool.length), 1)[0]!);
};

describe("ıstaka", () => {
  it("seri ve çift diz: hiçbir taş kaybolmaz, perler yan yana durur", () => {
    const random = createRandom(8);
    for (let i = 0; i < 200; i++) {
      for (const [n, rows, cols] of [[15, 2, 10], [22, 3, 10]] as const) {
        const hand = deal(n, random);
        for (const mode of ["melds", "pairs"] as const) {
          const slots = arrangeRack(hand, OKEY, mode, rows, cols);
          expect(slots).toHaveLength(rows * cols);
          expect(slots.filter((t) => t !== null).sort((a, b) => a! - b!)).toEqual([...hand].sort((a, b) => a - b));
        }
        if (n === 15) {
          const groups = rackGroups(arrangeRack(hand, OKEY, "melds", rows, cols), cols).map((g) => g.join());
          for (const meld of solve(hand, OKEY).melds) expect(groups.some((g) => g.includes(meld.tiles.join()))).toBe(true);
        }
      }
    }
  });

  it("el değişince düzen korunur", () => {
    expect(syncRack([1, null, 2, 3, null], [1, 3, 9])).toEqual([1, null, null, 3, 9]);
    expect(syncRack([1, 2], [1, 2, 3])).toEqual([1, 2, 3]);
  });

  it("taşıma: boşa koy, araya sok, dolu satırda yer değiştir", () => {
    expect(moveOnRack([1, 2, null, null], 0, 3, 4)).toEqual([null, 2, null, 1]);
    expect(moveOnRack([1, 2, 3, null, 4], 4, 1, 5)).toEqual([1, 4, 2, 3, null]);
    expect(moveOnRack([null, 2, 3, 4], 3, 1, 4)).toEqual([2, 4, 3, null]); // en yakın boşluk solda
    expect(moveOnRack([1, 2, 3, 4], 0, 3, 2)).toEqual([4, 2, 3, 1]);
    expect(moveOnRack([1, 2], 1, 1, 2)).toEqual([1, 2]);
  });

  it("gruplar satır sonunda ve boşlukta biter", () => {
    expect(rackGroups([1, 2, null, 3, 4, 5], 4)).toEqual([[1, 2], [3], [4, 5]]);
    expect(toMeld([kindFrom(0, 1)], OKEY)).toBeNull();
  });

  it("telefon dönünce (3×10 → 2×15 ve geri) gruplar sırasıyla ve bölünmeden taşınır", () => {
    const three: (number | null)[] = Array.from({ length: 30 }, () => null);
    // 1. satır: [1 2 3] _ [4 5 6 7]; 2. satır: [8 9]; 3. satır: [10 11 12 13 14 15]
    [1, 2, 3].forEach((t, i) => (three[i] = t));
    [4, 5, 6, 7].forEach((t, i) => (three[4 + i] = t));
    [8, 9].forEach((t, i) => (three[10 + i] = t));
    [10, 11, 12, 13, 14, 15].forEach((t, i) => (three[20 + i] = t));
    const wide = reflowRack(three, 10, 2, 15);
    expect(wide).toHaveLength(30);
    expect(rackGroups(wide, 15)).toEqual([[1, 2, 3], [4, 5, 6, 7], [8, 9], [10, 11, 12, 13, 14, 15]]);
    const back = reflowRack(wide, 15, 3, 10);
    expect(rackGroups(back, 10)).toEqual([[1, 2, 3], [4, 5, 6, 7], [8, 9], [10, 11, 12, 13, 14, 15]]);
    expect(back.filter((t) => t !== null).sort((a, b) => a! - b!)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
  });

  it("sığmayan grup bölünmez: aynı satırda yeterli boş yer varsa oraya bütün olarak konur", () => {
    // 2×10: 1. satır [1..6], 2. satır [11..14]; 2. satırdan sonra gelen 5'li grup ilk boş satır parçasına sığmaz,
    // ama 2. satırın sağında 5 boş yuva var.
    const slots: (number | null)[] = Array.from({ length: 20 }, () => null);
    [1, 2, 3, 4, 5, 6].forEach((t, i) => (slots[i] = t));
    [11, 12, 13, 14].forEach((t, i) => (slots[10 + i] = t));
    [21, 22, 23, 24, 25].forEach((t, i) => (slots[15 + i] = t));
    const out = reflowRack(slots, 10, 2, 10);
    expect(rackGroups(out, 10)).toContainEqual([21, 22, 23, 24, 25]);
  });

  it("Seri diz tekrar basınca: önce öteki per seçenekleri, sonra kalanlar sayı sırasıyla; sonunda başa döner", () => {
    const k = (color: number, n: number) => kindFrom(color, n);
    // Mavi 4-5-6 serisi ya da 5'lerin kütü: iki seçenek.
    const two = [k(1, 4), k(1, 5), k(1, 6), k(2, 5), k(3, 5)];
    const solutions = solveAll(two, OKEY);
    expect(solutions).toHaveLength(2);
    expect(solutions[0]).toEqual(solve(two, OKEY));
    expect(solutions.map((x) => x.value)).toEqual([3, 3]);
    expect(rackVariants(two, OKEY, 2, 10)).toHaveLength(2);

    // Tek seçenek: yalnız kalanların sırası değişir (renk sırası → sayı sırası).
    const one = [k(1, 1), k(1, 2), k(1, 3), k(2, 9), k(3, 4)];
    const first = arrangeRack(one, OKEY, "melds", 2, 10);
    const second = rearrangeRack(first, one, OKEY, "melds", 2, 10);
    const rest = (slots: (number | null)[]) => slots.filter((t) => t === k(2, 9) || t === k(3, 4));
    expect(rest(first)).toEqual([k(2, 9), k(3, 4)]);
    expect(rest(second)).toEqual([k(3, 4), k(2, 9)]);
    expect(rearrangeRack(second, one, OKEY, "melds", 2, 10)).toEqual(first);
    // Elle bozulmuş ıstaka ilk seçenekle başlar.
    expect(rearrangeRack(moveOnRack(first, 0, 19, 10), one, OKEY, "melds", 2, 10)).toEqual(first);
  });

  it("bütün seçenekler aynı değerde, perler geçerli, taş kaybolmaz", () => {
    const random = createRandom(21);
    for (let i = 0; i < 150; i++) {
      const hand = deal(i % 2 ? 15 : 22, random);
      const [goal, wrap] = i % 2 ? (["tiles", true] as const) : (["points", false] as const);
      const best = solve(hand, OKEY, goal, wrap).value;
      for (const x of solveAll(hand, OKEY, goal, wrap)) {
        expect(x.value).toBe(best);
        for (const meld of x.melds) expect(toMeld(meld.tiles, OKEY, wrap)).not.toBeNull();
        expect([...x.melds.flatMap((m) => m.tiles), ...x.rest].sort((a, b) => a - b)).toEqual([...hand].sort((a, b) => a - b));
      }
      for (const slots of rackVariants(hand, OKEY, 3, 10, goal, wrap)) {
        expect(slots.filter((t) => t !== null).sort((a, b) => a! - b!)).toEqual([...hand].sort((a, b) => a - b));
      }
    }
  });
});
