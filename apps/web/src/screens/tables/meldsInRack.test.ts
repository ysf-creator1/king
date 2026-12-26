import { kindFrom, meldPoints, toMeld } from "@king/games";
import { describe, expect, it } from "vitest";
import { meldsInRack } from "./meldsInRack";

const OKEY = kindFrom(3, 7);

describe("ıstakadaki perler", () => {
  it("bitişik taşların içindeki perler bulunur: en değerli bölünme, satır sonu ayırır", () => {
    const k = (color: number, n: number) => kindFrom(color, n);
    const find = (slots: (number | null)[], cols: number) =>
      meldsInRack(slots, cols, (tiles) => {
        const meld = toMeld(tiles, OKEY, false);
        return meld && { meld: [...tiles], value: meldPoints(meld) };
      });
    const run = [k(2, 8), k(2, 9), k(2, 10)];
    // Perin iki yanına değen taşlar dışarıda kalır.
    expect(find([k(0, 4), ...run, k(3, 8), k(3, 13)], 10)).toEqual([run]);
    // Aralıksız iki per; ortak olabilecek taş daha çok puan veren pere gider (7-8-9 + 10'lar, 7-8-9-10 değil).
    const tens = [k(2, 10), k(1, 10), k(0, 10)];
    expect(find([k(2, 7), k(2, 8), k(2, 9), ...tens], 10)).toEqual([[k(2, 7), k(2, 8), k(2, 9)], tens]);
    // Tek başına per olan dizi bölünmez; iki satıra yayılan taşlar per değildir.
    expect(find([1, 2, 3, 4, 5, 6].map((n) => k(1, n)), 10)).toHaveLength(1);
    expect(find([null, k(2, 8), k(2, 9), k(2, 10)], 3)).toEqual([]);
  });
});
