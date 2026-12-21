import { describe, expect, it } from "vitest";
import { autoPassDelay, motionScale, paceOf } from "./motion";
import { announceFor, timingFor } from "./settings";

describe("hareket hızı 1–10", () => {
  it("yavaştan hızlıya kat azalır; 5,5 eski Normal (2)", () => {
    const pace = (animSpeed: number) => paceOf({ speed: "normal", animSpeed });
    for (let level = 1; level < 10; level++) expect(pace(level)).toBeGreaterThan(pace(level + 1));
    expect(pace(5)).toBeGreaterThan(2);
    expect(pace(6)).toBeLessThan(2);
  });
  it("anında ve hareketi azalt 0; bekleme anında 0, hareketi azaltınca sürer", () => {
    expect(paceOf({ speed: "instant", animSpeed: 4 })).toBe(0);
    expect(motionScale({ speed: "normal", animSpeed: 4, reduceMotion: true })).toBe(0);
    expect(timingFor({ speed: "instant", animSpeed: 4 }).botMin).toBe(0);
    expect(timingFor({ speed: "normal", animSpeed: 4 }).botMin).toBeGreaterThan(0);
    expect(autoPassDelay({ speed: "instant", animSpeed: 4 })).toBe(300);
  });
  it("bekleme hızla birlikte değişir", () => {
    const slow = timingFor({ speed: "normal", animSpeed: 2 });
    const quick = timingFor({ speed: "normal", animSpeed: 9 });
    expect(slow.trickHold).toBeGreaterThan(quick.trickHold);
    expect(slow.botMax).toBeGreaterThan(quick.botMax);
  });
});

describe("King kontrat duyurusu süresi", () => {
  it("anında hızda yok; kendi seçimin daha kısa; hızla birlikte değişir", () => {
    expect(announceFor({ speed: "instant", animSpeed: 4 }, false)).toBe(0);
    const other = announceFor({ speed: "normal", animSpeed: 5.5 }, false);
    expect(other).toBe(1600);
    expect(announceFor({ speed: "normal", animSpeed: 5.5 }, true)).toBeLessThan(other);
    expect(announceFor({ speed: "normal", animSpeed: 9 }, false)).toBeLessThan(other);
  });
});
