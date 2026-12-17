import { createRandom } from "@king/engine";
import { describe, expect, it } from "vitest";
import { arrangeRack, moveOnRack, rackGroups, syncRack } from "../src/tiles/rack";
import { solve } from "../src/tiles/solver";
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
});
