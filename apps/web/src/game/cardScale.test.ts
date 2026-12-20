import { describe, expect, it } from "vitest";
import { cardScaleFor } from "./cardScale";

describe("kart ölçeği", () => {
  it("telefonda (dikey ve yan dönük) 1", () => {
    expect(cardScaleFor(390, 844)).toBe(1);
    expect(cardScaleFor(360, 640)).toBe(1);
    expect(cardScaleFor(844, 390)).toBe(1);
  });
  it("bilgisayarda ekran yüksekliğiyle büyür, sınırlar içinde", () => {
    expect(cardScaleFor(1280, 720)).toBe(1.44);
    expect(cardScaleFor(1920, 1080)).toBeCloseTo(2.16);
    expect(cardScaleFor(2560, 1440)).toBe(2.2);
  });
  it("tablette kısa kenara göre", () => {
    expect(cardScaleFor(768, 1024)).toBeCloseTo(1.37);
    expect(cardScaleFor(1024, 1366)).toBe(1.5);
  });
});
