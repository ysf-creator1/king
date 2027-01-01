import { describe, expect, it } from "vitest";
import { IllegalMove, defaultRules, holdFactor } from "../src/core";
import { settledEnding, slowestTurns } from "../src/tavla/ending";
import { tavlaGame, turnuvaGame, type TavlaState } from "../src/tavla/game";
import { OFF, TAVLA_FIELDS, TURNUVA_FIELDS, canDouble, distinctTurns, type TavlaRules, type TurnuvaRules } from "../src/tavla/view";

const RULES = defaultRules<TavlaRules>(TAVLA_FIELDS);
const TURNUVA = defaultRules<TurnuvaRules>(TURNUVA_FIELDS);
/** Hane → pul sayısı; kalanlar toplanmış sayılır (`0` elle verilmediyse). */
const mk = (points: Record<number, number>): number[] => {
  const side = Array.from({ length: 26 }, (_, i) => points[i] ?? 0);
  if (points[OFF] === undefined) side[OFF] = 15 - side.reduce((a, b) => a + b, 0);
  return side;
};

describe("kesinleşen oyun: hesap", () => {
  it("en kötü zar hesabı, bütün zarların denendiği tam hesapla aynı", { timeout: 30_000 }, () => {
    const none = mk({ [OFF]: 0 });
    const memo = new Map<string, number>();
    /** Her turda en kötü zar gelir, oyuncu en iyi hamleyi yapar. */
    const exact = (me: readonly number[]): number => {
      if (me[OFF] === 15) return 0;
      const key = me.join();
      const known = memo.get(key);
      if (known !== undefined) return known;
      let worst = 0;
      for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) worst = Math.max(worst, 1 + Math.min(...distinctTurns({ me, op: none }, [a, b]).map((t) => exact(t.result.me))));
      memo.set(key, worst);
      return worst;
    };
    let checked = 0;
    const each = (top: number, left: number, points: Record<number, number>) => {
      if (top === 0) {
        expect(slowestTurns(mk(points)), JSON.stringify(points)).toBe(exact(mk(points)));
        checked++;
        return;
      }
      for (let n = 0; n <= left; n++) each(top - 1, left - n, { ...points, [top]: n });
    };
    each(6, 5, {});
    each(10, 2, {});
    expect(checked).toBeGreaterThan(500);
  });

  it("kaybeden hep 6-6 atsa da yetişemiyorsa kesin; bir tur payı varsa değil", () => {
    // Kazananın 4 pulu 1. hanede: en geç iki atış. Kaybedenin 5 pulu 6-6 ile iki atış ister.
    const winner = mk({ 1: 4 });
    expect(settledEnding([mk({ 1: 5 }), winner], 1, RULES)).toEqual({ seat: 0, kind: "won" });
    // Sıra kaybedendeyse iki atışı var: yetişebilir.
    expect(settledEnding([mk({ 1: 5 }), winner], 0, RULES)).toBeNull();
    expect(settledEnding([mk({ 1: 9 }), winner], 0, RULES)).toEqual({ seat: 0, kind: "won" });
    // Koltuklar değişince de aynı.
    expect(settledEnding([winner, mk({ 1: 9 })], 1, RULES)).toEqual({ seat: 1, kind: "won" });
  });

  it("kazanan bu atışta kesin bitiriyorsa sorulmaz; pullar geçişmediyse de", () => {
    expect(settledEnding([mk({ 6: 15 }), mk({ 1: 2 })], 1, RULES)).toBeNull();
    // Kaybedenin 24'teki pulu kazananın 2. hanesinin gerisinde: kırabilir.
    expect(settledEnding([mk({ 24: 1, 6: 14 }), mk({ 2: 4 })], 0, RULES)).toBeNull();
  });

  it("mars: kurtulabiliyorsa beklenir, kurtulamıyorsa mars; ayar kapalıysa yalnız oyun", () => {
    const winner = mk({ 1: 4 });
    // Hepsi evde: ilk atışta pul toplar, mars olmaz.
    expect(settledEnding([mk({ 6: 15 }), winner], 0, RULES)).toBeNull();
    // Sekiz pul evin dışında: iki atışta (8 altılı) eve girer ama toplayamaz.
    const far = mk({ 12: 8, 6: 7 });
    expect(settledEnding([far, winner], 0, RULES)).toEqual({ seat: 0, kind: "mars" });
    expect(settledEnding([mk({ 12: 7, 6: 8 }), winner], 0, RULES)).toBeNull();
    expect(settledEnding([far, winner], 0, { ...RULES, mars: false })).toEqual({ seat: 0, kind: "won" });
  });

  it("turnuva: üçlü mars tek marsa inebiliyorsa beklenir; ayar kapalıyken mars", () => {
    const winner = mk({ 1: 4 });
    // Dokuz pul kazananın evinde (19–23): iki atışta sekizi çıkar.
    const deep = mk({ 23: 9, 12: 6 });
    expect(settledEnding([deep, winner], 0, TURNUVA)).toEqual({ seat: 0, kind: "backgammon" });
    expect(settledEnding([mk({ 23: 8, 12: 7 }), winner], 0, TURNUVA)).toBeNull();
    expect(settledEnding([mk({ 18: 8, 12: 7 }), winner], 0, TURNUVA)).toEqual({ seat: 0, kind: "mars" });
    expect(settledEnding([deep, winner], 0, { ...TURNUVA, backgammon: false })).toEqual({ seat: 0, kind: "mars" });
  });
});

describe("kesinleşen oyun: motor", () => {
  /** 0. oyuncu son hamlesini yapınca 1. oyuncunun yetişemeyeceği kesinleşir. */
  const settle = (loser = mk({ 12: 8, 6: 7 }), rules: Partial<TavlaRules> = {}) => {
    const base = tavlaGame.create({ ...RULES, ...rules }, 2, 1);
    const state: TavlaState = { ...base, turn: 0, step: "move", dice: [2, 1], sides: [mk({ 1: 6 }), loser] };
    return tavlaGame.apply(state, 0, { type: "play", steps: [{ from: 1, die: 2 }, { from: 1, die: 1 }] });
  };

  it("kaybedene sorulur; cevap gelene dek kimse oynayamaz", () => {
    const state = settle();
    expect(state.ending).toEqual({ seat: 1, kind: "mars", points: 2, answer: null });
    expect(tavlaGame.acting(state)).toEqual([1]);
    expect(tavlaGame.viewFor(state, 0).ending).toEqual(state.ending);
    expect(() => tavlaGame.apply(state, 1, { type: "roll" })).toThrow(IllegalMove);
    expect(() => tavlaGame.apply(state, 0, { type: "concede" })).toThrow(IllegalMove);
  });

  it("evet: oyun kesinleşen sonuçla biter", () => {
    const mars = tavlaGame.apply(settle(), 1, { type: "concede" });
    expect(mars).toMatchObject({ phase: "roundOver", scores: [2, 0], result: { winner: 0, notes: [{ code: "mars", seat: 0, n: 2 }, { code: "conceded", seat: 1 }] } });
    expect(tavlaGame.next(mars)).toMatchObject({ phase: "play", ending: null, turn: 0 });
    const won = tavlaGame.apply(settle(mk({ 12: 8, 6: 6 }), { matchTo: 1 }), 1, { type: "concede" });
    expect(won).toMatchObject({ phase: "over", winners: [0], scores: [1, 0] });
  });

  it("hayır: oyun sürer, aynı oyunda bir daha sorulmaz", () => {
    let state = tavlaGame.apply(settle(), 1, { type: "playOn" });
    expect(state).toMatchObject({ phase: "play", turn: 1, step: "roll", ending: { answer: "playOn" } });
    expect(state.events.at(-1)).toMatchObject({ type: "playOn", seat: 1 });
    expect(() => tavlaGame.apply(state, 1, { type: "concede" })).toThrow(IllegalMove);
    while (state.phase === "play") {
      expect(state.ending?.answer).toBe("playOn");
      state = tavlaGame.apply(state, state.turn, tavlaGame.decide(tavlaGame.viewFor(state, state.turn), "medium", () => 0.5));
    }
    expect(state).toMatchObject({ scores: [2, 0], result: { notes: [{ code: "mars" }] } });
  });

  it("bilgisayar uzatmaz; küp varken katlanamaz ve sayı küple çarpılır", () => {
    const state = settle();
    expect(tavlaGame.decide(tavlaGame.viewFor(state, 1), "easy", () => 0)).toEqual({ type: "concede" });
    // Soru masayı bekletmez: bilgisayar olağan düşünme süresiyle cevap verir.
    expect(holdFactor(tavlaGame, { ...state, ending: null }, state)).toBe(0);
    const base = turnuvaGame.create(TURNUVA, 2, 1);
    const start = { ...base, turn: 1, step: "move" as const, dice: [2, 1], cube: { value: 2, owner: null, offer: null, crawford: false }, sides: [mk({ 12: 14, 6: 1 }), mk({ 1: 8 })] };
    const asked = turnuvaGame.apply(start, 1, { type: "play", steps: [{ from: 1, die: 2 }, { from: 1, die: 1 }] });
    expect(asked.ending).toEqual({ seat: 0, kind: "mars", points: 4, answer: null });
    expect(canDouble(turnuvaGame.viewFor(asked, 0))).toBe(false);
    expect(() => turnuvaGame.apply(asked, 0, { type: "double" })).toThrow(IllegalMove);
    expect(turnuvaGame.apply(asked, 0, { type: "concede" }).scores).toEqual([0, 4]);
  });

  it("soruya hayır denince sonuç yine aynı çıkar (300 oyun)", { timeout: 60_000 }, () => {
    let asked = 0;
    for (let seed = 1; seed <= 300; seed++) {
      let state = tavlaGame.create({ ...RULES, matchTo: 1 }, 2, seed);
      let n = seed;
      const random = () => (n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
      while (state.phase === "play") {
        const seat = tavlaGame.acting(state)[0]!;
        const move = state.ending?.answer === null ? ({ type: "playOn" } as const) : tavlaGame.decide(tavlaGame.viewFor(state, seat), "medium", random);
        state = tavlaGame.apply(state, seat, move);
      }
      if (!state.ending) continue;
      asked++;
      expect(state.result).toMatchObject({ winner: 1 - state.ending.seat, notes: [{ code: state.ending.kind, n: state.ending.points }] });
    }
    expect(asked).toBeGreaterThan(100);
  });

  it("ağdan gelen cevap okunur; sorudan önceki kayıt sürer", () => {
    expect(tavlaGame.parseMove({ type: "concede" })).toEqual({ type: "concede" });
    expect(tavlaGame.parseMove({ type: "playOn", x: 1 })).toEqual({ type: "playOn" });
    const { ending: _none, ...old } = tavlaGame.create(RULES, 2, 3);
    expect(tavlaGame.viewFor(old, 0).ending).toBeNull();
    expect(tavlaGame.acting(old)).toEqual([old.turn]);
  });
});
