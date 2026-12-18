import { describe, expect, it } from "vitest";
import { IllegalMove, defaultRules } from "../src/core";
import { kizGame } from "../src/kiz/game";
import { KIZ_FIELDS, applyRoll, startHome, type KizHome, type KizRules } from "../src/kiz/view";
import { playOut } from "./harness";

const RULES = defaultRules<KizRules>(KIZ_FIELDS);
const count = (h: KizHome) => h.closed.reduce((a, b) => a + b, 0) + h.open.reduce((a, b) => a + b, 0) + h.off;

describe("kız tavlası", () => {
  it("başlangıç: 1–3'te ikişer, 4–6'da üçer kapalı pul", () => {
    expect(startHome().closed).toEqual([0, 2, 2, 2, 3, 3, 3]);
    expect(count(startHome())).toBe(15);
  });

  it("zar sayısındaki haneden bir pul açılır; çiftte o hanenin hepsi; boş hane boşa gider", () => {
    const a = applyRoll(startHome(), [1, 4]);
    expect(a.closed).toEqual([0, 1, 2, 2, 2, 3, 3]);
    expect(a.open).toEqual([0, 1, 0, 0, 1, 0, 0]);
    const d = applyRoll(startHome(), [5, 5]);
    expect(d.closed[5]).toBe(0);
    expect(d.open[5]).toBe(3);
    const empty = applyRoll({ ...startHome(), closed: [0, 0, 2, 2, 3, 3, 3] }, [1, 1]);
    expect(empty.open[1]).toBe(0);
  });

  it("hepsi açılınca toplanır (aynı zarın ikincisi de toplamaya geçer)", () => {
    const last: KizHome = { closed: [0, 0, 0, 1, 0, 0, 0], open: [0, 2, 2, 1, 3, 3, 3], off: 0 };
    const after = applyRoll(last, [3, 6]);
    expect(after.closed[3]).toBe(0);
    expect(after.open[6]).toBe(2);
    expect(after.off).toBe(1);
    expect(applyRoll({ closed: [0, 0, 0, 0, 0, 0, 0], open: [0, 0, 0, 0, 3, 0, 0], off: 12 }, [4, 4]).off).toBe(15);
  });

  it("yalnız sırası gelen zar atar", () => {
    const state = kizGame.create(RULES, 2, 3);
    expect(() => kizGame.apply(state, 1 - state.turn, { type: "roll" })).toThrow(IllegalMove);
    const next = kizGame.apply(state, state.turn, { type: "roll" });
    expect(next.turn).toBe(1 - state.turn);
    expect(next.lastRoll!.seat).toBe(state.turn);
  });

  for (const mars of [true, false]) {
    for (const matchTo of [1, 3, 5]) {
      it(`maç biter: ${matchTo} sayı, mars ${mars ? "açık" : "kapalı"}`, () => {
        const { state } = playOut(kizGame, { rules: { matchTo, mars }, players: 2, seed: matchTo * 5 + Number(mars), levels: ["easy", "hard"], check: (s) => s.homes.forEach((h: KizHome) => expect(count(h)).toBe(15)) });
        expect(state.phase).toBe("over");
        expect(Math.max(...state.scores)).toBeGreaterThanOrEqual(matchTo);
        if (!mars) expect(state.result.deltas.every((d: number) => d <= 1)).toBe(true);
      });
    }
  }
});
