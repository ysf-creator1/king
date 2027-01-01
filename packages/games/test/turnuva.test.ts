import { describe, expect, it } from "vitest";
import { IllegalMove, defaultRules } from "../src/core";
import { decideTurnuva } from "../src/tavla/ai";
import { tavlaGame, turnuvaGame, type TurnuvaState } from "../src/tavla/game";
import { startSide } from "../src/tavla/view";
import { OFF, TURNUVA_FIELDS, canDouble, gamePoints, type TurnuvaRules } from "../src/tavla/view";
import { playOut } from "./harness";

const RULES = defaultRules<TurnuvaRules>(TURNUVA_FIELDS);
const empty = () => Array.from({ length: 26 }, () => 0);
const board = (set: Record<number, number>) => {
  const a = empty();
  for (const [k, v] of Object.entries(set)) a[Number(k)] = v;
  return a;
};

/** 0 sırada, zar atmadan önce; 0 bir hamlede bitirebilir. */
function atRoll(rules: Partial<TurnuvaRules> = {}, set: Partial<TurnuvaState> = {}): TurnuvaState {
  const state = turnuvaGame.create({ ...RULES, ...rules }, 2, 3);
  return { ...state, turn: 0, step: "roll", dice: [], sides: [board({ 1: 1, [OFF]: 14 }), board({ 24: 15 })], ...set };
}

describe("turnuva tavlası", () => {
  it("küp: katla → karşı taraf karar verir; kabul edince değer iki katı, küp onda", () => {
    const state = atRoll();
    expect(canDouble(turnuvaGame.viewFor(state, 0))).toBe(true);
    expect(canDouble(turnuvaGame.viewFor(state, 1))).toBe(false);
    const offered = turnuvaGame.apply(state, 0, { type: "double" });
    expect(turnuvaGame.acting(offered)).toEqual([1]);
    expect(() => turnuvaGame.apply(offered, 0, { type: "roll" })).toThrow(IllegalMove);
    const taken = turnuvaGame.apply(offered, 1, { type: "take" });
    expect(taken.cube).toMatchObject({ value: 2, owner: 1, offer: null });
    // Olayın adı okey/101'in yerden taş alma olayıyla ("take") karışmamalı.
    expect(taken.events.at(-1)).toMatchObject({ type: "accept", seat: 1, value: 2 });
    expect(turnuvaGame.acting(taken)).toEqual([0]);
    // Küp artık 1'de: 0 yeniden katlayamaz.
    expect(() => turnuvaGame.apply(taken, 0, { type: "double" })).toThrow(IllegalMove);
    // Zar atılınca katlanmaz.
    const rolled = { ...taken, step: "move" as const, dice: [3, 1] };
    expect(() => turnuvaGame.apply({ ...rolled, turn: 1 }, 1, { type: "double" })).toThrow(IllegalMove);
  });

  it("pes eden küpün değeri kadar kaybeder; kabul edilen küp sonucu katlar (mars ×2, üçlü mars ×3)", () => {
    const dropped = turnuvaGame.apply(turnuvaGame.apply(atRoll(), 0, { type: "double" }), 1, { type: "drop" });
    expect(dropped).toMatchObject({ phase: "roundOver", scores: [1, 0] });
    expect(dropped.result!.notes[0]).toMatchObject({ code: "dropped", seat: 1, n: 1 });
    const taken = turnuvaGame.apply(turnuvaGame.apply(atRoll(), 0, { type: "double" }), 1, { type: "take" });
    const finish = turnuvaGame.apply({ ...taken, step: "move", dice: [3, 1] }, 0, { type: "play", steps: [{ from: 1, die: 3 }] });
    // Rakip hiç toplamadı ve pulları benim evimde (onun 19–24'ü): üçlü mars × küp 2.
    expect(finish.scores).toEqual([6, 0]);
    expect(finish.result!.notes[0]).toMatchObject({ code: "backgammon", n: 6 });
  });

  it("puan: tek 1, mars 2, üçlü mars 3 (ayar kapalıyken 2)", () => {
    expect(gamePoints(board({ [OFF]: 1, 24: 14 }), RULES)).toBe(1);
    expect(gamePoints(board({ 18: 15 }), RULES)).toBe(2);
    expect(gamePoints(board({ 18: 14, 25: 1 }), RULES)).toBe(3);
    expect(gamePoints(board({ 20: 15 }), RULES)).toBe(3);
    expect(gamePoints(board({ 20: 15 }), { ...RULES, backgammon: false })).toBe(2);
  });

  it("Crawford: maça bir sayı kalınca sonraki oyunda küp yok (bir kez; ayar kapalıyken var)", () => {
    for (const crawford of [true, false]) {
      const state = atRoll({ matchTo: 3, crawford }, { scores: [1, 0] });
      const end = turnuvaGame.apply({ ...state, step: "move", dice: [3, 1], sides: [board({ 1: 1, [OFF]: 14 }), board({ 1: 14, [OFF]: 1 })] }, 0, { type: "play", steps: [{ from: 1, die: 3 }] });
      expect(end.scores).toEqual([2, 0]);
      const next = turnuvaGame.next(end);
      expect(next.cube!.crawford).toBe(crawford);
      if (crawford) {
        const roll = { ...next, step: "roll" as const, dice: [] };
        expect(canDouble(turnuvaGame.viewFor({ ...roll, turn: 1 }, 1))).toBe(false);
        // Crawford oyunundan sonra küp yine kullanılır.
        const after = turnuvaGame.next({ ...next, phase: "roundOver", scores: [2, 1] });
        expect(after.cube!.crawford).toBe(false);
      }
    }
  });

  it("bot maç puanına bakar: maça bir sayı kalan katlamaz; rakip bir sayı kalmışken geride olan hemen katlar", () => {
    const random = () => 0.5;
    // Koşuda açık ara önde; mars ihtimali yok.
    const ahead = atRoll({}, { sides: [board({ 6: 5, 5: 5, 4: 5 }), board({ 6: 5, 5: 4, 4: 3, 9: 1, 13: 2 })] });
    expect(decideTurnuva(turnuvaGame.viewFor(ahead, 0), "medium", random)).toEqual({ type: "double" });
    for (const level of ["easy", "medium", "hard"] as const) {
      const matchPoint = { ...ahead, scores: [4, 2] };
      expect(decideTurnuva(turnuvaGame.viewFor(matchPoint, 0), level, random).type).not.toBe("double");
    }
    // Eşit konum, rakip maça bir sayı uzakta, Crawford oyunu geçti: geride olan katlar.
    const behind = atRoll({}, { sides: [startSide(), startSide()], scores: [2, 4] });
    for (const level of ["medium", "hard"] as const) expect(decideTurnuva(turnuvaGame.viewFor(behind, 0), level, random)).toEqual({ type: "double" });
  });

  it("düz tavlada önceki oyunu kazanan başlar (ilk zar yok); turnuvada her oyun ilk zarla", () => {
    const tavla = tavlaGame.create(defaultRules(tavlaGame.fields), 2, 1);
    const over = { ...tavla, phase: "roundOver" as const, result: { deltas: [0, 1], winner: 1, notes: [] } };
    const next = tavlaGame.next(over);
    expect(next).toMatchObject({ turn: 1, step: "roll", opening: null, dice: [] });
    expect(next.events.at(-1)).toMatchObject({ type: "winnerStarts", seat: 1 });
    const cup = { ...atRoll(), phase: "roundOver" as const, result: { deltas: [0, 1], winner: 1, notes: [] } };
    expect(turnuvaGame.next(cup).opening).not.toBeNull();
  });

  it("tek oyun tavlada küp yok", () => {
    const state = tavlaGame.create(defaultRules(tavlaGame.fields), 2, 1);
    expect(state.cube).toBeNull();
    expect(() => tavlaGame.apply({ ...state, step: "roll", dice: [] }, state.turn, { type: "double" })).toThrow(IllegalMove);
  });

  it.each([{}, { crawford: false }, { backgammon: false }, { matchTo: 3 }])("botlarla maç biter: %j", { timeout: 60_000 }, (over) => {
    for (let seed = 1; seed <= 3; seed++) {
      const { state } = playOut(turnuvaGame, { rules: { ...RULES, ...over }, players: 2, seed, levels: ["hard", "medium", "easy"][seed % 3] === "easy" ? ["easy", "hard"] : ["medium", "hard"] });
      expect(state.phase).toBe("over");
      expect(Math.max(...state.scores)).toBeGreaterThanOrEqual(state.rules.matchTo);
    }
  });
});
