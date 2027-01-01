import { describe, expect, it } from "vitest";
import { createRandom } from "@king/engine";
import { defaultRules } from "../src/core";
import { chances, cubeValues, decideTavla, decideTurnuva } from "../src/tavla/ai";
import { Replies, toBoard } from "../src/tavla/ai/net";
import { Stakes, stakesOf } from "../src/tavla/ai/stakes";
import { tavlaGame, turnuvaGame, type TavlaState, type TurnuvaState } from "../src/tavla/game";
import { OFF, TAVLA_FIELDS, TURNUVA_FIELDS, distinctTurns, startSide, type Side, type TavlaRules, type TurnuvaRules } from "../src/tavla/view";

const TAVLA = defaultRules<TavlaRules>(TAVLA_FIELDS);
const TURNUVA = defaultRules<TurnuvaRules>(TURNUVA_FIELDS);
const board = (set: Record<number, number>) => {
  const a = Array.from({ length: 26 }, () => 0);
  for (const [k, v] of Object.entries(set)) a[Number(k)] = v;
  return a;
};
const random = () => 0.5;

/** 0 oynar; hamlesinden sonraki konumu. */
function play(me: number[], op: number[], dice: number[], over: Partial<TavlaState> = {}): number[] {
  const base = tavlaGame.create(TAVLA, 2, 1);
  const state: TavlaState = { ...base, turn: 0, step: "move", dice, opening: null, sides: [me, op], ...over };
  return tavlaGame.apply(state, 0, decideTavla(tavlaGame.viewFor(state, 0), "expert", random)).sides[0]!;
}

const cup = (set: Partial<TurnuvaState>): TurnuvaState => ({ ...turnuvaGame.create(TURNUVA, 2, 3), turn: 0, step: "roll", dice: [], opening: null, ...set });

describe("tavla yapay zekâsı", () => {
  it("hızlı hamle üretici motorla aynı sonuçları verir (vur-kaç açık ve yasak, kırık, toplama, çift)", () => {
    const luck = createRandom(11);
    const replies = new Replies();
    const die = () => 1 + Math.floor(luck() * 6);
    for (let game = 0; game < 12; game++) {
      const hitRun = game % 2 === 0;
      let side: Side = { me: startSide(), op: startSide() };
      while (side.me[OFF]! < 15 && side.op[OFF]! < 15) {
        const dice = [die(), die()];
        const turns = distinctTurns(side, dice, hitRun);
        const count = replies.generate(toBoard(side.me, side.op), dice[0]!, dice[1]!, hitRun);
        const fast = replies.boards.slice(0, count).map((b) => b.join()).sort();
        expect(fast).toEqual(turns.map((t) => [...t.result.me, ...t.result.op].join()).sort());
        const next = turns.length > 0 ? turns[Math.floor(luck() * turns.length)]!.result : side;
        side = { me: next.op, op: next.me };
      }
    }
  });

  it("vur-kaç yasakken kırması bol konumlarda da üretici motorla aynı", { timeout: 30_000 }, () => {
    const luck = createRandom(5);
    const upTo = (n: number) => Math.floor(luck() * n);
    const replies = new Replies();
    let limited = 0;
    for (let i = 0; i < 600; i++) {
      const me = Array.from({ length: 26 }, () => 0);
      const op = Array.from({ length: 26 }, () => 0);
      for (let k = 0; k < 15; k++) me[1 + upTo(i % 3 === 0 ? 6 : 12)]!++;
      for (let p = 19; p <= 24; p++) if (me[25 - p] === 0 && luck() < 0.6) op[p] = 1;
      op[1] = 15 - op.reduce((sum, n) => sum + n, 0);
      const high = 1 + upTo(6);
      const dice = [high, i % 2 === 0 ? high : 1 + upTo(6)];
      const turns = distinctTurns({ me, op }, dice, false);
      if (turns.length < distinctTurns({ me, op }, dice, true).length) limited++;
      const count = replies.generate(toBoard(me, op), dice[0]!, dice[1]!, false);
      const fast = replies.boards.slice(0, count).map((b) => b.join()).sort();
      expect(fast).toEqual(turns.map((t) => [...t.result.me, ...t.result.op].join()).sort());
    }
    expect(limited).toBeGreaterThan(20);
  });

  it("bilinen açılışları oynar: 3-1 beşinci kapı, 4-2 dördüncü kapı, 6-1 yedinci kapı", () => {
    expect(play(startSide(), startSide(), [3, 1])).toEqual(board({ 24: 2, 13: 5, 8: 2, 6: 4, 5: 2 }));
    expect(play(startSide(), startSide(), [4, 2])).toEqual(board({ 24: 2, 13: 5, 8: 2, 6: 4, 4: 2 }));
    expect(play(startSide(), startSide(), [6, 1])).toEqual(board({ 24: 2, 13: 4, 8: 2, 7: 2, 6: 5 }));
  });

  it("toplarken zar boşa gitmez: toplanabilen iki pulu da toplar", () => {
    expect(play(board({ 6: 2, 5: 2, 4: 2, 3: 2, 2: 2, 1: 2, [OFF]: 3 }), board({ 6: 3, 5: 3, 4: 3, [OFF]: 6 }), [6, 5])[OFF]).toBe(5);
  });

  it("koşuda ve toplamada hiçbir seviye saçmalamaz; temas varken Kolay yanılabilir, Ekstra zor yanılmaz", () => {
    const luck = createRandom(4);
    const at = (me: number[], op: number[], dice: number[], level: "easy" | "medium" | "hard" | "expert") => {
      const state: TavlaState = { ...tavlaGame.create(TAVLA, 2, 1), turn: 0, step: "move", dice, opening: null, sides: [me, op] };
      return tavlaGame.apply(state, 0, decideTavla(tavlaGame.viewFor(state, 0), level, luck)).sides[0]!;
    };
    const home = board({ 6: 2, 5: 2, 4: 2, 3: 2, 2: 2, 1: 2, [OFF]: 3 });
    for (const level of ["easy", "medium", "hard"] as const) for (let i = 0; i < 20; i++) expect(at(home, board({ 6: 3, 5: 3, 4: 3, [OFF]: 6 }), [6, 5], level)[OFF]).toBe(5);
    const openings = (level: "easy" | "expert") => new Set(Array.from({ length: 20 }, () => at(startSide(), startSide(), [3, 1], level).join())).size;
    expect(openings("easy")).toBeGreaterThan(3);
    expect(openings("expert")).toBe(1);
  });

  it("küp: eşit oyunda hiçbir seviye katlamaz", () => {
    const luck = createRandom(5);
    const view = turnuvaGame.viewFor(cup({ sides: [startSide(), startSide()] }), 0);
    for (const level of ["easy", "medium", "hard", "expert"] as const) for (let i = 0; i < 50; i++) expect(decideTurnuva(view, level, luck)).toEqual({ type: "roll" });
  });

  it("kazanma ihtimali: eşit başlangıçta zarı atan az önde, kapalı evde kırık pulla çok geride", () => {
    const stakes = stakesOf(tavlaGame.viewFor(tavlaGame.create(TAVLA, 2, 1), 0), 0);
    const start = chances({ me: startSide(), op: startSide() }, false, stakes);
    expect(start[0]).toBeGreaterThan(0.49);
    expect(start[0]).toBeLessThan(0.57);
    const shut = chances({ me: board({ 25: 2, 13: 5, 8: 3, 6: 5 }), op: board({ 7: 3, 6: 3, 5: 3, 4: 2, 3: 2, 2: 2 }) }, false, stakes);
    expect(shut[0]).toBeLessThan(0.2);
  });

  it("maça bir sayı kala mars değersiz; 4-0 geride mars tek oyundan çok değerli", () => {
    const last = new Stakes(1, 5, 1, 1, TAVLA, false);
    expect(last.won[1]).toBeCloseTo(last.won[0]!);
    const behind = new Stakes(5, 1, 1, 1, TAVLA, false);
    expect(behind.won[1]! - behind.won[0]!).toBeGreaterThan(1);
    expect(behind.lost[1]).toBeCloseTo(behind.lost[0]!);
    // Mars kapalıyken hiç ayrımı yok.
    const off = new Stakes(5, 5, 1, 1, { ...TAVLA, mars: false }, false);
    expect(off.won[1]).toBeCloseTo(off.won[0]!);
  });

  it("küp: eşitken katlamaz, kazanacağı belliyken katlar; umutsuz pes eder, az geride olan kabul eder", () => {
    const even = cup({ sides: [startSide(), startSide()] });
    expect(decideTurnuva(turnuvaGame.viewFor(even, 0), "expert", random)).toEqual({ type: "roll" });
    // Koşu: 0 on iki pulunu toplamış, 1 hâlâ uzakta ama mars tehlikesi yok.
    const won = cup({ sides: [board({ 2: 2, 1: 2, [OFF]: 11 }), board({ 6: 5, 5: 4, 4: 4, [OFF]: 2 })] });
    expect(decideTurnuva(turnuvaGame.viewFor(won, 0), "expert", random)).toEqual({ type: "double" });
    expect(decideTurnuva(turnuvaGame.viewFor(turnuvaGame.apply(won, 0, { type: "double" }), 1), "expert", random)).toEqual({ type: "drop" });
    const offered = turnuvaGame.apply(even, 0, { type: "double" });
    expect(decideTurnuva(turnuvaGame.viewFor(offered, 1), "expert", random)).toEqual({ type: "take" });
    // Mars kokusu varken katlamaz: rakip pes eder, 1 sayıda kalır.
    const mars = cup({ sides: [board({ 6: 5, 5: 5, 4: 5 }), startSide()] });
    expect(decideTurnuva(turnuvaGame.viewFor(mars, 0), "expert", random)).toEqual({ type: "roll" });
    expect(cubeValues(turnuvaGame.viewFor(won, 0), 0).doubled).toBeGreaterThan(1);
  });
});
