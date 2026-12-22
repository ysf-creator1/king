import { describe, expect, it } from "vitest";
import { BTN, chooseSpot } from "./spot";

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
