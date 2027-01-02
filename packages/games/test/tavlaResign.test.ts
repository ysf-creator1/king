import { describe, expect, it } from "vitest";
import { IllegalMove, defaultRules } from "../src/core";
import { decideTavla } from "../src/tavla/ai";
import { tavlaGame, turnuvaGame, type TavlaState, type TurnuvaState } from "../src/tavla/game";
import { OFF, TAVLA_FIELDS, TURNUVA_FIELDS, canAskResign, canDouble, canResign, resignPoints, type TavlaRules, type TurnuvaRules } from "../src/tavla/view";

const RULES = defaultRules<TavlaRules>(TAVLA_FIELDS);
const TURNUVA = defaultRules<TurnuvaRules>(TURNUVA_FIELDS);
/** Hane → pul sayısı; kalanlar toplanmış sayılır. */
const mk = (points: Record<number, number>): number[] => {
  const side = Array.from({ length: 26 }, (_, i) => points[i] ?? 0);
  side[OFF] = 15 - side.reduce((a, b) => a + b, 0);
  return side;
};
/** İki oyuncu da topluyor; 0. oyuncu zar atacak. */
const late = (mine = mk({ 1: 4, 2: 4 }), theirs = mk({ 1: 4, 2: 4 }), rules: Partial<TavlaRules> = {}): TavlaState => ({
  ...tavlaGame.create({ ...RULES, ...rules }, 2, 1),
  turn: 0,
  step: "roll",
  dice: [],
  opening: null,
  sides: [mine, theirs],
});
const view = (state: TavlaState, seat = 0) => tavlaGame.viewFor(state, seat);

describe("tavlada pes etme", () => {
  it("yalnız oyunun sonlarında (biri pul toplayınca), kendi sıramda ve zar atmadan önce", () => {
    const early = late(mk({ 24: 2, 13: 5, 8: 3, 6: 5 }), mk({ 24: 2, 13: 5, 8: 3, 6: 5 }));
    expect(canResign(view(early))).toBe(false);
    for (const type of ["resign", "askResign"] as const) {
      expect(() => tavlaGame.apply(early, 0, { type })).toThrow(IllegalMove);
      expect(() => tavlaGame.apply(late(), 1, { type })).toThrow(IllegalMove);
      expect(() => tavlaGame.apply({ ...late(), step: "move", dice: [2, 1] }, 0, { type })).toThrow(IllegalMove);
    }
    expect(canResign(view(late()))).toBe(true);
    expect(canResign(view(late(), 1))).toBe(false);
    // Yalnız karşısının toplaması da yeter.
    expect(canResign(view(late(mk({ 6: 15 }))))).toBe(true);
  });

  it("kendisi pes eder: pul topladıysa 1 sayı, toplamadıysa mars; mars kapalıysa 1", () => {
    const one = tavlaGame.apply(late(), 0, { type: "resign" });
    expect(one).toMatchObject({ phase: "roundOver", scores: [0, 1], resign: { seat: 0, by: 0, answer: "yes" }, result: { winner: 1, notes: [{ code: "won", seat: 1, n: 1 }, { code: "resigned", seat: 0 }] } });
    expect(tavlaGame.next(one)).toMatchObject({ phase: "play", turn: 1, resign: null });
    const none = mk({ 6: 15 });
    expect(resignPoints(view(late(none)), 0)).toBe(2);
    expect(tavlaGame.apply(late(none), 0, { type: "resign" })).toMatchObject({ scores: [0, 2], result: { notes: [{ code: "mars" }, { code: "resigned" }] } });
    expect(tavlaGame.apply(late(none, mk({ 1: 8 }), { mars: false }), 0, { type: "resign" }).scores).toEqual([0, 1]);
    expect(tavlaGame.apply(late(undefined, undefined, { matchTo: 1 }), 0, { type: "resign" })).toMatchObject({ phase: "over", winners: [1] });
  });

  it("teklif: cevap gelene dek oyun bekler; kabul edilince teklif eden alır", () => {
    const asked = tavlaGame.apply(late(), 0, { type: "askResign" });
    expect(asked.resign).toEqual({ seat: 1, by: 0, kind: "won", points: 1, answer: null });
    expect(tavlaGame.acting(asked)).toEqual([1]);
    expect(tavlaGame.viewFor(asked, 1).resign).toEqual(asked.resign);
    expect(() => tavlaGame.apply(asked, 0, { type: "roll" })).toThrow(IllegalMove);
    expect(() => tavlaGame.apply(asked, 0, { type: "resignYes" })).toThrow(IllegalMove);
    expect(() => tavlaGame.apply(late(), 1, { type: "resignYes" })).toThrow(IllegalMove);
    expect(tavlaGame.apply(asked, 1, { type: "resignYes" })).toMatchObject({ phase: "roundOver", scores: [1, 0], result: { winner: 0, notes: [{ code: "won", seat: 0 }, { code: "resigned", seat: 1 }] } });
  });

  it("ret cezasız: sayı ve konum değişmez; aynı turda bir daha sorulmaz, sonraki turda sorulur", () => {
    const start = late();
    let state = tavlaGame.apply(tavlaGame.apply(start, 0, { type: "askResign" }), 1, { type: "resignNo" });
    expect(state).toMatchObject({ phase: "play", turn: 0, step: "roll", scores: [0, 0], sides: start.sides });
    expect(state.events.at(-1)).toMatchObject({ type: "resignNo", seat: 1 });
    expect(canAskResign(view(state))).toBe(false);
    expect(canResign(view(state))).toBe(true);
    expect(() => tavlaGame.apply(state, 0, { type: "askResign" })).toThrow(IllegalMove);
    do {
      const seat = state.turn;
      state = tavlaGame.apply(state, seat, tavlaGame.decide(tavlaGame.viewFor(state, seat), "medium", () => 0.5));
    } while (state.turn !== 0 || state.step !== "roll");
    expect(canAskResign(view(state))).toBe(true);
    expect(tavlaGame.acting(tavlaGame.apply(state, 0, { type: "askResign" }))).toEqual([1]);
  });

  it("turnuva: sayı küple çarpılır, üçlü mars sayılır; teklif beklerken katlanamaz", () => {
    const cube = { value: 2, owner: 0, offer: null, crawford: false };
    const state: TurnuvaState = { ...turnuvaGame.create(TURNUVA, 2, 1), turn: 0, step: "roll", dice: [], opening: null, cube, sides: [mk({ 1: 8 }), mk({ 24: 1, 6: 14 })] };
    expect(resignPoints(turnuvaGame.viewFor(state, 0), 1)).toBe(6);
    const asked = turnuvaGame.apply(state, 0, { type: "askResign" });
    expect(asked.resign).toMatchObject({ kind: "backgammon", points: 6 });
    expect(canDouble(turnuvaGame.viewFor(asked, 0))).toBe(false);
    expect(() => turnuvaGame.apply(asked, 0, { type: "double" })).toThrow(IllegalMove);
    expect(turnuvaGame.apply(asked, 1, { type: "resignYes" }).scores).toEqual([6, 0]);
    // Katlama cevap beklerken pes de edilemez.
    const doubled = turnuvaGame.apply(state, 0, { type: "double" });
    expect(() => turnuvaGame.apply(doubled, 0, { type: "askResign" })).toThrow(IllegalMove);
  });

  describe("bilgisayar", () => {
    const answer = (mine: number[], theirs: number[], rules: Partial<TavlaRules> = {}) => {
      const asked = tavlaGame.apply(late(mine, theirs, rules), 0, { type: "askResign" });
      const all = (["easy", "medium", "hard", "expert"] as const).map((level) => decideTavla(tavlaGame.viewFor(asked, 1), level, () => 0.5).type);
      expect(new Set(all).size).toBe(1);
      return all[0];
    };
    it("umudu kalmadıysa kabul eder", () => {
      expect(answer(mk({ 1: 2, 2: 2 }), mk({ 6: 5, 5: 5, 4: 2 }))).toBe("resignYes");
      expect(answer(mk({ 1: 2, 2: 2 }), mk({ 6: 5, 5: 5, 4: 2 }), { matchTo: 1 })).toBe("resignYes");
    });
    it("önde ya da başa başsa reddeder; kurtulabileceği marsı vermez", () => {
      expect(answer(mk({ 1: 4, 2: 4 }), mk({ 1: 4, 2: 4 }))).toBe("resignNo");
      expect(answer(mk({ 6: 10 }), mk({ 1: 2 }))).toBe("resignNo");
      expect(answer(mk({ 1: 4, 2: 4, 3: 3 }), mk({ 6: 15 }))).toBe("resignNo");
    });
  });

  it("ağdan okunur; eski kayıt sürer", () => {
    for (const type of ["resign", "askResign", "resignYes", "resignNo"] as const) expect(tavlaGame.parseMove({ type, x: 1 })).toEqual({ type });
    const { resign: _none, ...old } = late();
    expect(tavlaGame.viewFor(old, 0).resign).toBeNull();
    expect(tavlaGame.acting(old)).toEqual([0]);
  });
});
