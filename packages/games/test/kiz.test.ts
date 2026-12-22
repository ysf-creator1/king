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

  it("yalnız sırası gelen zar atar; pulları oyuncu kendisi oynar", () => {
    const state = kizGame.create(RULES, 2, 3);
    const seat = state.turn;
    expect(() => kizGame.apply(state, 1 - seat, { type: "roll" })).toThrow(IllegalMove);
    let next = kizGame.apply(state, seat, { type: "roll" });
    expect(next.lastRoll!.seat).toBe(seat);
    // Başta her hanede kapalı pul var: zar atılınca pul kendiliğinden açılmaz, sıra da geçmez.
    expect(next.turn).toBe(seat);
    expect(next.homes[seat]).toEqual(startHome());
    expect(() => kizGame.apply(next, seat, { type: "roll" })).toThrow(IllegalMove);
    const view = kizGame.viewFor(next, seat);
    expect(view.playable.length).toBeGreaterThan(0);
    const wrong = [1, 2, 3, 4, 5, 6].find((d) => !view.playable.includes(d))!;
    expect(() => kizGame.apply(next, seat, { type: "play", die: wrong })).toThrow(IllegalMove);
    while (next.turn === seat) next = kizGame.apply(next, seat, { type: "play", die: kizGame.viewFor(next, seat).playable[0]! });
    expect(next.homes[seat]).toEqual(applyRoll(startHome(), next.lastRoll!.dice));
    expect(kizGame.viewFor(next, 1 - seat).left).toEqual([]);
  });

  it("oynanamayan zar boşa gider; son kapalı pul açılınca öteki zar toplar", () => {
    const state = kizGame.create(RULES, 2, 3);
    const seat = state.turn;
    state.homes[seat] = { closed: [0, 0, 0, 1, 0, 0, 0], open: [0, 2, 2, 1, 3, 3, 3], off: 0 };
    state.lastRoll = { seat, dice: [3, 5] };
    state.left = [3, 5];
    expect(kizGame.viewFor(state, seat).playable).toEqual([3]);
    const a = kizGame.apply(state, seat, { type: "play", die: 3 });
    expect(kizGame.viewFor(a, seat).playable).toEqual([5]);
    const b = kizGame.apply(a, seat, { type: "play", die: 5 });
    expect(b.homes[seat]!.off).toBe(1);
    expect(b.turn).toBe(1 - seat);
    // Haneler boşsa zar hiç oynanmaz: sıra hemen geçer.
    state.homes[seat] = { closed: [0, 0, 0, 0, 0, 0, 0], open: [0, 2, 0, 0, 0, 0, 0], off: 13 };
    state.left = [3, 5];
    expect(kizGame.viewFor(state, seat).playable).toEqual([]);
  });

  it("hamle ayrıştırma", () => {
    expect(kizGame.parseMove({ type: "play", die: 4 })).toEqual({ type: "play", die: 4 });
    expect(kizGame.parseMove({ type: "play", die: 7 })).toBeNull();
    expect(kizGame.parseMove({ type: "play", die: 2.5 })).toBeNull();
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
