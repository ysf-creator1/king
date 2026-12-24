import { describe, expect, it } from "vitest";
import { ROOMY, SCALES, pickColumns, pickScale, type Columns, type Fill } from "./fitTiles";

/** Tam boyda alanın `load` katını kaplayan taşlar; satırlara bölünme yüzünden alanın %90'ından sonrası sığmaz. */
const table = (load: number) => (scale: number): Fill => ({ area: load * scale ** 2, fits: load * scale ** 2 <= 0.9 });

describe("yerdeki taşların boyu", () => {
  it("yer dolana kadar küçülmez", () => {
    for (const load of [0, 0.3, 0.6, 0.8, 0.89]) expect(pickScale(1, table(load))).toBe(1);
  });

  it("dolunca %80 doluluğa iner, daha fazla küçülmez", () => {
    const scale = pickScale(1, table(0.95));
    expect(0.95 * scale ** 2).toBeLessThanOrEqual(ROOMY);
    expect(scale).toBeGreaterThanOrEqual(0.9);
  });

  it("küçüldükten sonra yer yeniden dolana kadar aynı boyda kalır", () => {
    const scale = pickScale(1, table(0.95));
    expect(pickScale(scale, table(0.97))).toBe(scale);
    expect(pickScale(scale, table(0.94))).toBe(scale);
    expect(pickScale(scale, table(1.2))).toBeLessThan(scale);
  });

  it("yer açılınca (yeni el, geri al) yine büyür", () => {
    expect(pickScale(0.774, table(0.1))).toBe(1);
  });

  it("%80'e inen boy yoksa sığan en büyük boy, o da yoksa en küçüğü", () => {
    expect(pickScale(1, (scale) => ({ fits: scale < 0.7, area: 0.85 }))).toBe(SCALES.find((s) => s < 0.7));
    expect(pickScale(1, () => ({ fits: false, area: 2 }))).toBe(SCALES.at(-1));
  });
});

describe("çiftlerin sütun sayısı", () => {
  const options = (...list: [tile: number, hidden?: number][]): Columns[] => list.map(([tile, hidden = 0], i) => ({ cols: i + 1, tile, hidden }));

  it("az çift tek sütunda tam boy sığıyorsa öyle kalır", () => {
    expect(pickColumns(1, options([36], [36], [28]))).toBe(1);
  });

  it("çift çoğalıp taşlar küçülünce yan yana iki çift olur", () => {
    expect(pickColumns(1, options([24], [36], [30]))).toBe(2);
  });

  it("kazanç küçükse sütun sayısı değişmez", () => {
    expect(pickColumns(2, options([24], [33], [34]))).toBe(2);
  });

  it("hiçbiri sığmıyorsa en az kaydıran seçilir", () => {
    expect(pickColumns(1, options([22, 290], [22, 50], [22, 6]))).toBe(3);
  });

  it("yeni elde yer açılınca az sütuna döner", () => {
    expect(pickColumns(3, options([36], [36], [36]))).toBe(1);
  });

  it("şimdiki sütun sayısı artık yoksa (geri al) en az sütundan başlar", () => {
    expect(pickColumns(3, options([30], [36]))).toBe(2);
  });
});
