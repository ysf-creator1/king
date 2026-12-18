import { describe, expect, it } from "vitest";
import { flightDuration, planFlights, type Snap } from "./plan";

const at = (cx: number, cy: number, zone = "hand"): Snap => ({
  cx,
  cy,
  w: 70,
  h: 100,
  rot: 0,
  scale: 1,
  zone,
});
const map = (entries: [string, Snap][]) => new Map(entries);

describe("uçuş planı", () => {
  it("bölge değiştiren nesne kayar; aynı bölgede ya da kısa kayma canlanmaz", () => {
    const prev = map([
      ["c:H5", at(100, 700)],
      ["c:S2", at(160, 700)],
      ["c:D3", at(220, 700)],
    ]);
    const next = map([
      ["c:H5", at(200, 300, "pile")],
      ["c:S2", at(130, 700)],
      ["c:D3", at(222, 705, "pile")],
    ]);
    const plans = planFlights(prev, next, {}, new Set());
    expect(plans).toEqual([
      {
        type: "move",
        key: "c:H5",
        from: prev.get("c:H5"),
        to: next.get("c:H5"),
        delay: 0,
      },
    ]);
  });

  it("yeni gelen nesne ipucundaki yerden gelir; aynı yerden gelenler sırayla", () => {
    const next = map([
      ["t:1", at(10, 10)],
      ["t:2", at(20, 10)],
      ["t:3", at(30, 10)],
    ]);
    const plans = planFlights(
      new Map(),
      next,
      {
        origin: (k) => (k === "t:3" ? null : { anchor: "deck", faceDown: true }),
      },
      new Set(),
    );
    expect(plans).toMatchObject([
      { type: "enter", key: "t:1", anchor: "deck", faceDown: true, delay: 0 },
      { type: "enter", key: "t:2", anchor: "deck", faceDown: true, delay: 40 },
    ]);
  });

  it("ipucu yoksa yeni gelen ve kaybolan için uçuş yok; kaybolan ipucundaki yere gider", () => {
    const prev = map([
      ["c:H5", at(10, 10)],
      ["c:S2", at(20, 10)],
    ]);
    expect(planFlights(prev, new Map(), {}, new Set())).toEqual([]);
    const plans = planFlights(prev, new Map(), { dest: (k) => (k === "c:S2" ? { anchor: "seat-1", delay: 100 } : null) }, new Set());
    expect(plans).toEqual([
      {
        type: "exit",
        key: "c:S2",
        from: prev.get("c:S2"),
        anchor: "seat-1",
        faceDown: false,
        delay: 100,
      },
    ]);
  });

  it("nesnesiz hareket bir kez oynanır; sayısı kadar kopya sırayla", () => {
    const extra = [
      {
        id: "e7",
        from: "seat-1",
        to: "seat-2",
        kind: "card" as const,
        count: 2,
      },
    ];
    expect(planFlights(new Map(), new Map(), { extra }, new Set())).toEqual([
      {
        type: "phantom",
        id: "e7",
        kind: "card",
        from: "seat-1",
        to: "seat-2",
        delay: 0,
      },
      {
        type: "phantom",
        id: "e7",
        kind: "card",
        from: "seat-1",
        to: "seat-2",
        delay: 40,
      },
    ]);
    expect(planFlights(new Map(), new Map(), { extra }, new Set(["e7"]))).toEqual([]);
  });

  it("süre yolla artar, sınırı var", () => {
    expect(flightDuration(0)).toBe(160);
    expect(flightDuration(500)).toBe(270);
    expect(flightDuration(5000)).toBe(420);
  });
});
