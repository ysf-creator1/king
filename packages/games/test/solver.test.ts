import { createRandom } from "@king/engine";
import { describe, expect, it } from "vitest";
import { solve, solvePairs } from "../src/tiles/solver";
import { FAKE, KINDS, TILE_COUNT, WILD, colorOfKind, faceOf, kindFrom, meldPoints, numberOfKind, okeyFor, toMeld, type Meld } from "../src/tiles/tiles";

/** "y1 b5 k9 r13": sarı, mavi, siyah (k), kırmızı. İkinci eş için sonuna ' konur; F sahte okey. */
function tiles(text: string): number[] {
  return text.split(" ").map((t) => {
    if (t.startsWith("F")) return FAKE + (t.endsWith("'") ? KINDS : 0);
    const kind = kindFrom("ybkr".indexOf(t[0]!), parseInt(t.slice(1), 10));
    return kind + (t.endsWith("'") ? KINDS : 0);
  });
}
const OKEY = kindFrom(3, 7); // kırmızı 7
const names = (meld: Meld) => meld.faces.map((f) => "ybkr"[colorOfKind(f)]! + numberOfKind(f)).join(" ");

describe("taşlar", () => {
  it("okey göstergenin bir fazlasıdır, 13'ten sonra 1; sahte okey onun yerine geçer", () => {
    expect(okeyFor(tiles("b5")[0]!)).toBe(kindFrom(1, 6));
    expect(okeyFor(tiles("k13")[0]!)).toBe(kindFrom(2, 1));
    expect(faceOf(tiles("r7'")[0]!, OKEY)).toBe(WILD);
    expect(faceOf(tiles("F")[0]!, OKEY)).toBe(OKEY);
  });

  it("per denetimi: seri, küt, 12-13-1, okeyin yeri", () => {
    expect(names(toMeld(tiles("b4 b5 b6"), OKEY)!)).toBe("b4 b5 b6");
    expect(names(toMeld(tiles("b6 b4 b5"), OKEY)!)).toBe("b4 b5 b6");
    expect(names(toMeld(tiles("y12 y13 y1"), OKEY)!)).toBe("y12 y13 y1");
    expect(toMeld(tiles("y13 y1 y2"), OKEY)).toBeNull();
    expect(toMeld(tiles("b4 b5"), OKEY)).toBeNull();
    expect(toMeld(tiles("b4 b5 k6"), OKEY)).toBeNull();
    expect(toMeld(tiles("b4 b4' k4"), OKEY)).toBeNull();
    expect(toMeld(tiles("b4 k4 r4 y4"), OKEY)!.type).toBe("set");
    // Okey oyuncunun koyduğu yerde: başta 4, sonda 7.
    expect(names(toMeld(tiles("r7 b5 b6"), OKEY)!)).toBe("b4 b5 b6");
    expect(names(toMeld(tiles("b5 b6 r7"), OKEY)!)).toBe("b5 b6 b7");
    expect(names(toMeld(tiles("y11 r7 y13"), OKEY)!)).toBe("y11 y12 y13");
    expect(toMeld(tiles("r5 r6 F"), OKEY)!.type).toBe("run");
  });
});

describe("el çözücü", () => {
  it("bilinen eller", () => {
    expect(solve(tiles("b1 b2 b3 k5 r5 y5 r9 r10 r11 r12 y11 y12 y13 y1"), OKEY).rest).toEqual([]);
    // Paylaşılan taş: 5'ler küte mi seriye mi.
    expect(solve(tiles("b4 b5 b6 b5' k5 r5"), OKEY).value).toBe(6);
    expect(solve(tiles("b4 b5 r7 r7'"), OKEY).value).toBe(4);
    expect(solve(tiles("b1 b2 b3 b4 b5 b6 b7 b8 b9 b10 b11 b12 b13"), OKEY).value).toBe(13);
    expect(solve(tiles("b1 b4 k7 r9"), OKEY).value).toBe(0);
  });

  it("101 hedefi: en çok puan", () => {
    const s = solve(tiles("b1 k1 r1 b11 b12 b13 b1'"), OKEY, "points");
    expect(s.value).toBe(3 + 37); // 1'lerden biri 13'ün üstüne
    expect(s.melds.reduce((sum, m) => sum + meldPoints(m), 0)).toBe(s.value);
  });

  it("çiftler: okey en büyük teki tamamlar", () => {
    const s = solvePairs(tiles("b1 b1' k4 k4' r9 y3 r7"), OKEY);
    expect(s.pairs).toHaveLength(3);
    expect(s.rest).toEqual(tiles("y3"));
  });

  /** Kaba kuvvet: bütün 3–5'lik perleri deneyerek en iyi örtüş. */
  function brute(hand: readonly number[], okey: number): number {
    const melds: number[] = [];
    const n = hand.length;
    for (let mask = 0; mask < 2 ** n; mask++) {
      const chosen = hand.filter((_, i) => mask & (1 << i));
      if (chosen.length >= 3 && chosen.length <= 5 && toMeld(chosen, okey)) melds.push(mask);
    }
    const memo = new Map<number, number>();
    const go = (used: number): number => {
      const known = memo.get(used);
      if (known !== undefined) return known;
      let best = 0;
      for (const m of melds) if ((m & used) === 0) best = Math.max(best, bits(m) + go(used | m));
      memo.set(used, best);
      return best;
    };
    return go(0);
  }
  const bits = (m: number) => m.toString(2).replaceAll("0", "").length;

  it("rastgele küçük ellerde kaba kuvvetle aynı sonuç; perler geçerli ve taşlar korunur", () => {
    const random = createRandom(11);
    for (let round = 0; round < 250; round++) {
      // Per çıksın diye dar sayı aralığı.
      const pool = Array.from({ length: TILE_COUNT }, (_, i) => i).filter((t) => t % KINDS === FAKE || t % KINDS === OKEY || (t % 13) + 1 <= 5 || (t % KINDS) % 13 >= 11);
      const hand: number[] = [];
      while (hand.length < 9) hand.push(pool.splice(Math.floor(random() * pool.length), 1)[0]!);
      const s = solve(hand, OKEY);
      expect(s.value, hand.join(",")).toBe(brute(hand, OKEY));
      expect([...s.melds.flatMap((m) => m.tiles), ...s.rest].sort((a, b) => a - b)).toEqual([...hand].sort((a, b) => a - b));
      for (const meld of s.melds) {
        expect(meld.tiles.length).toBeGreaterThanOrEqual(3);
        expect(toMeld(meld.tiles, OKEY)).not.toBeNull();
        meld.tiles.forEach((t, i) => expect([WILD, meld.faces[i]]).toContain(faceOf(t, OKEY)));
      }
    }
  });

  it("22 taşlık 101 eli hızlı çözülür", () => {
    const random = createRandom(5);
    const t0 = performance.now();
    for (let round = 0; round < 200; round++) {
      const pool = Array.from({ length: TILE_COUNT }, (_, i) => i);
      const hand: number[] = [];
      while (hand.length < 22) hand.push(pool.splice(Math.floor(random() * pool.length), 1)[0]!);
      solve(hand, OKEY, "points");
    }
    expect((performance.now() - t0) / 200).toBeLessThan(30);
  });
});
