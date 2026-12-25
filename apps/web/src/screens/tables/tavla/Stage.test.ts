import { applyStep, startSide, type GameEvent, type Side, type Step } from "@king/games";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { columnX, geometry } from "./layout";
import { Stage, type StageInput, type StageLook } from "./Stage";

const geo = geometry(378, 544);
const look: StageLook = { geo, scale: 1, sound: false, air: true, dice: "throw", nameOf: (a, b) => `${a}${b}` };
const start: Side = { me: startSide(), op: startSide() };
const after = (steps: readonly Step[], side = start) => steps.reduce((at, step) => applyStep(at, step)!, side);
const event = (id: number, seat: number, type: string, value: string): GameEvent => ({ id, seat, type, value }) as GameEvent;

let host: HTMLElement;
let settled: number;
const make = (over: Partial<StageLook> = {}) => new Stage(host, { ...look, ...over }, (id) => (settled = id));
const input = (over: Partial<StageInput> = {}): StageInput => ({ events: [event(1, 0, "roll", "5-3")], me: 0, key: "a", done: [], side: start, rolled: 0, dice: [5, 3], ...over });

/** Ekranda görünen pullar: hane başına kaç pul (benim numaramla), yalnız benimkiler. */
function shown(): Record<number, number> {
  const out: Record<number, number> = {};
  for (const el of host.querySelectorAll<HTMLElement>("[data-owner=me]")) {
    const [x, y] = /translate\((.+)px, (.+)px\)/.exec(el.style.transform)!.slice(1).map(Number) as [number, number];
    const cx = x + Number.parseFloat(el.style.width) / 2;
    for (let p = 1; p <= 24; p++) if (Math.abs(columnX(geo, p) - cx) < 1 && y > geo.h / 2 === p <= 12) out[p] = (out[p] ?? 0) + 1;
  }
  return out;
}
const used = () => host.querySelectorAll("[data-used]").length;
const name = () => host.textContent;

describe("tavla sahnesi", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const board = document.createElement("div");
    host = document.createElement("div");
    board.append(host);
    settled = -1;
  });
  afterEach(() => vi.useRealTimers());

  it("masaya dönünce hareketsiz yerleşir ve hemen oturmuş sayılır", () => {
    make().update(input());
    expect(settled).toBe(1);
    expect(shown()).toEqual({ 24: 2, 13: 5, 8: 3, 6: 5 });
  });

  it("adım oynanınca pul gider, zarı solar; geri alınca döner", async () => {
    const stage = make();
    stage.update(input());
    const done = [{ from: 13, die: 5 }];
    stage.update(input({ done, side: after(done) }));
    await vi.runAllTimersAsync();
    expect(shown()).toMatchObject({ 13: 4, 8: 4 });
    expect(used()).toBe(1);
    stage.update(input());
    await vi.runAllTimersAsync();
    expect(shown()).toMatchObject({ 13: 5, 8: 3 });
    expect(used()).toBe(0);
  });

  it("geri alınan pul daha yoldayken aynı haneden sürüklenen pul asılı kalmaz", async () => {
    const stage = make();
    stage.update(input());
    const first = [{ from: 13, die: 5 }];
    stage.update(input({ done: first, side: after(first) }));
    // Pul uçarken geri alınır, hemen aynı haneden başka pul tutulur.
    stage.update(input());
    expect(stage.grab(13)).toBe(true);
    stage.drag(200, 200);
    await vi.runAllTimersAsync();
    stage.drop(true);
    const second = [{ from: 13, die: 3 }];
    stage.update(input({ done: second, side: after(second) }));
    await vi.runAllTimersAsync();
    expect(shown()).toEqual({ 24: 2, 13: 4, 10: 1, 8: 3, 6: 5 });
  });

  it("boşa bırakılan pul yerine döner", () => {
    const stage = make();
    stage.update(input());
    stage.grab(6);
    stage.drag(20, 300);
    expect(shown()[6]).toBe(4);
    stage.drop(false);
    expect(shown()[6]).toBe(5);
  });

  it("rakibin zarı ve hamlesi sırayla oynar; bitince oturmuş sayılır, adı yazılır", async () => {
    const stage = make();
    stage.update(input({ events: [event(1, 0, "move", "13/5")], rolled: null, dice: [] }));
    const steps = [{ from: 13, die: 6 }, { from: 7, die: 1 }];
    const theirs = after(steps);
    stage.update(input({ events: [event(1, 0, "move", "13/5"), event(2, 1, "roll", "1-6"), event(3, 1, "move", "13/6 7/1")], key: "b", side: { me: theirs.op, op: theirs.me }, rolled: null, dice: [] }));
    expect(settled).toBe(1);
    await vi.advanceTimersByTimeAsync(460);
    expect(name()).toContain("61");
    expect(settled).toBe(1);
    await vi.runAllTimersAsync();
    expect(settled).toBe(3);
    expect(used()).toBe(2);
  });

  it("hareket kapalıyken her şey beklemeden yerindedir", () => {
    const stage = make({ scale: 0 });
    stage.update(input({ events: [event(1, 1, "move", "13/6")], rolled: null, dice: [] }));
    stage.update(input({ events: [event(1, 1, "move", "13/6"), event(2, 0, "roll", "5-3")], key: "b" }));
    expect(settled).toBe(2);
    const done = [{ from: 13, die: 5 }, { from: 8, die: 3 }];
    stage.update(input({ events: [event(1, 1, "move", "13/6"), event(2, 0, "roll", "5-3")], key: "b", done, side: after(done) }));
    expect(shown()).toEqual({ 24: 2, 13: 4, 8: 3, 6: 5, 5: 1 });
    expect(used()).toBe(2);
  });

  it("yeni maçta olay sayacı baştan başlar: tahta yeniden kurulur", () => {
    const stage = make();
    stage.update(input({ events: [event(40, 0, "roll", "5-3")], side: after([{ from: 13, die: 5 }]) }));
    stage.update(input({ events: [event(1, 0, "roll", "2-1")], dice: [2, 1] }));
    expect(settled).toBe(1);
    expect(shown()).toEqual({ 24: 2, 13: 5, 8: 3, 6: 5 });
  });
});
