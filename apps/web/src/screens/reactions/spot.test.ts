import { describe, expect, it } from "vitest";
import { bubbleSpot, BTN, chooseSpot } from "./spot";

const plate = { left: 20, top: 700, right: 200, bottom: 740 };

describe("tepki düğmelerinin yeri", () => {
  it("boşsa plakanın sağı", () => {
    expect(chooseSpot(plate, [], 400, 800, null)).toMatchObject({ at: 0, left: 208, top: 720 - BTN / 2 });
  });

  it("sağda yazı varsa plakanın üstü; yazı gidince yerinde kalır, zıplamaz", () => {
    const text = { left: 210, top: 705, right: 380, bottom: 735 };
    const above = chooseSpot(plate, [text], 400, 800, null);
    expect(above.at).toBe(1);
    expect(above.top).toBeLessThan(plate.top);
    expect(chooseSpot(plate, [], 400, 800, above.at).at).toBe(1);
  });

  it("her yer doluysa ekrana sığan ilk aday", () => {
    const wall = { left: 0, top: 0, right: 400, bottom: 800 };
    expect(chooseSpot(plate, [wall], 400, 800, null).at).toBe(0);
  });
});

describe("bubbleSpot", () => {
  const size = { width: 200, height: 170 };
  const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });

  it("plakanın üstünde; yer yoksa altında, alt düğmelere inecekse en üstte", () => {
    expect(bubbleSpot(size, box(300, 400, 400, 440), undefined, 800, 800)).toEqual({ left: 250, top: 226 });
    expect(bubbleSpot(size, box(300, 10, 400, 40), undefined, 800, 800).top).toBe(44);
    expect(bubbleSpot(size, box(610, 164, 816, 189), undefined, 824, 344).top).toBe(6);
  });

  it("bilgisayarda kendi tepkim elin önünde, ortada", () => {
    expect(bubbleSpot(size, box(1190, 596, 1430, 620), box(0, 670, 1180, 900), 1440, 900)).toEqual({ left: 490, top: 486 });
  });
});
