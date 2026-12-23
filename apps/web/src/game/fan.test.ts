import { describe, expect, it } from "vitest";
import { suitOrderOf } from "./settings";
import { CARD_H, CARD_W, FAN_REF_WIDTH, FAN_STEP, FRONT_DROP, FRONT_SHIFT, fanLayout, fanRowLayout, sortForHand } from "./fan";

describe("yelpaze el", () => {
  it("7 kart ve altı tek sıra", () => {
    for (let n = 1; n <= 7; n++) expect(new Set(fanLayout(n).slots.map((s) => s.row))).toEqual(new Set([0]));
  });

  it.each([8, 9, 12, 13])("%i kart: arka sıra ⌈n/2⌉, ön sıra ⌊n/2⌋, yarım adım kaymış", (n) => {
    const { slots } = fanLayout(n);
    const back = slots.filter((s) => s.row === 0);
    const front = slots.filter((s) => s.row === 1);
    expect(back).toHaveLength(Math.ceil(n / 2));
    expect(front).toHaveLength(Math.floor(n / 2));
    expect(front[0]!.x - back[0]!.x).toBe(FRONT_SHIFT);
    expect(back[1]!.x - back[0]!.x).toBe(FAN_STEP);
    expect(Math.round(front[0]!.y - back[0]!.y)).toBeGreaterThanOrEqual(FRONT_DROP - 10);
  });

  it("dönüş k × 3.5°, yay k² × 2.2 px; ortadaki kart düz", () => {
    const { slots } = fanLayout(5);
    expect(slots.map((s) => s.rotate)).toEqual([-7, -3.5, 0, 3.5, 7]);
    expect(slots[0]!.y - slots[2]!.y).toBeCloseTo(4 * 2.2);
  });

  it.each([7, 13])("büyük kart ayarında (dar yerleşim) %i kart da sığar", (n) => {
    const width = FAN_REF_WIDTH / 1.2;
    const { slots } = fanLayout(n, width);
    expect(Math.min(...slots.map((s) => s.x))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...slots.map((s) => s.x + CARD_W))).toBeLessThanOrEqual(width);
  });

  it("normal genişlikte tek sıranın adımı değişmez", () => {
    const { slots } = fanLayout(7);
    expect(slots[1]!.x - slots[0]!.x).toBe(FAN_STEP);
  });

  it("13 kart referans genişliğe sığar ve ortalanır", () => {
    const { slots } = fanLayout(13);
    const left = Math.min(...slots.map((s) => s.x));
    const right = Math.max(...slots.map((s) => s.x + CARD_W));
    expect(left).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(FAN_REF_WIDTH);
    expect(left).toBeCloseTo(FAN_REF_WIDTH - right);
  });

  it("el sıralaması: ♠ ♥ ♣ ♦, renk içinde büyükten küçüğe", () => {
    expect(sortForHand(["D3", "S2", "H14", "C8", "S14", "D13", "H5", "C11"])).toEqual([
      "S14",
      "S2",
      "H14",
      "H5",
      "C11",
      "C8",
      "D13",
      "D3",
    ]);
  });

  // Bilgisayarda 13 kartlık elin kenar kartları ekranın altında kesiliyordu (20.12.2026).
  it.each([[4, 600], [7, 900], [13, 650], [13, 1200], [20, 650]])("yatay el (%i kart, %i px): eğik kart ve soluk kart yükseklikte kalır", (n, width) => {
    const { slots, height } = fanRowLayout(n, width);
    for (const slot of slots) {
      const a = (slot.rotate * Math.PI) / 180;
      // Dönen kartın en alt köşesi (dönüş kartın ortasından) + oynanamaz kartın 6 px inişi.
      const bottom = slot.y + CARD_H / 2 + (CARD_W / 2) * Math.abs(Math.sin(a)) + (CARD_H / 2) * Math.cos(a) + 6;
      expect(bottom).toBeLessThanOrEqual(height);
    }
  });

  it("el sıralaması ayara göre: ♥ ♠ ♦ ♣ ve küçükten büyüğe", () => {
    expect(sortForHand(["D3", "S2", "H14", "C8", "S14", "D13", "H5", "C11"], suitOrderOf("HSDC"), "asc")).toEqual([
      "H5",
      "H14",
      "S2",
      "S14",
      "D3",
      "D13",
      "C8",
      "C11",
    ]);
  });
});
