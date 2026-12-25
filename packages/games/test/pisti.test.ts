import type { CardId } from "@king/engine";
import { describe, expect, it } from "vitest";
import { IllegalMove, defaultRules, holdFactor } from "../src/core";
import { decidePisti } from "../src/pisti/ai";
import { pistiGame, type PistiState } from "../src/pisti/game";
import { PISTI_FIELDS, cardPoints, captures, type PistiRules } from "../src/pisti/view";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<PistiRules>(PISTI_FIELDS);

function at(set: Partial<PistiState>, players = 2): PistiState {
  return { ...pistiGame.create(RULES, players, 3), turn: 0, hidden: 0, ...set };
}
const play = (s: PistiState, card: CardId) => pistiGame.apply(s, s.turn, { type: "play", card });

function checkCards(state: PistiState): void {
  const all = [...state.deck, ...state.pile, ...state.hands.flat(), ...state.taken.flat()];
  expect(all).toHaveLength(52);
  expect(new Set(all).size).toBe(52);
}

describe("pişti", () => {
  it("dağıtım: yerde 4 (üçü kapalı, üstte vale olmaz), herkese 4", () => {
    for (let seed = 1; seed < 30; seed++) {
      const state = pistiGame.create(RULES, 2, seed);
      checkCards(state);
      expect(state.pile).toHaveLength(4);
      expect(state.pile[3]!.slice(1)).not.toBe("11");
      expect(pistiGame.viewFor(state, 0).pile.slice(0, 3)).toEqual([null, null, null]);
      expect(state.hands.map((h) => h.length)).toEqual([4, 4]);
    }
  });

  it("aynı sayı ya da vale alır; puanlar", () => {
    expect(captures("H5", "S5")).toBe(true);
    expect(captures("H11", "S5")).toBe(true);
    expect(captures("H6", "S5")).toBe(false);
    expect(captures("H5", null)).toBe(false);
    expect((["C2", "D10", "S11", "H14", "H13"] as CardId[]).map(cardPoints)).toEqual([2, 3, 1, 1, 0]);
  });

  it("tek karta aynısı pişti (10), valeye vale 20; valeyle tek kartı almak pişti değil", () => {
    const base = { hands: [["H5", "S11", "C3"], ["D9", "D3"]] as CardId[][], deck: ["S2"] as CardId[] };
    const p = play(at({ ...base, pile: ["S5"] }), "H5");
    expect(p.pistis[0]).toEqual([10]);
    expect(p.taken[0]).toEqual(["S5", "H5"]);
    expect(play(at({ ...base, pile: ["D11"] }), "S11").pistis[0]).toEqual([20]);
    expect(play(at({ ...base, pile: ["D7"] }), "S11").pistis[0]).toEqual([]);
    expect(play(at({ ...base, pile: ["D7", "S5"] }), "H5").pistis[0]).toEqual([]);
    expect(() => play(at({ ...base, pile: ["S5"] }), "H9")).toThrow(IllegalMove);
  });

  it("eller bitince yeniden dağıtılır; deste bitince yerde kalan son alana gider ve el sayılır", () => {
    const refill = play(play(at({ hands: [["H5"], ["D9"]], pile: ["S2"], deck: ["C3", "C4", "C5", "C6", "C7", "C8", "C9", "C10"] }), "H5"), "D9");
    expect(refill.hands.map((h) => h.length)).toEqual([4, 4]);
    // Son kartlar: 0 alır, 1 atar → yerde kalan 0'a gider.
    const end = play(play(at({ hands: [["H5"], ["D9"]], pile: ["S5"], deck: [], taken: [["C2", "D10"], ["S14"]], scores: [0, 0] }), "H5"), "D9");
    expect(end.phase).toBe("roundOver");
    expect(end.taken[0]).toEqual(["C2", "D10", "S5", "H5", "D9"]);
    // Elin son kartıyla alınan tek kart pişti değil.
    const last = play(at({ hands: [[], ["D9"]], turn: 1, pile: ["S9"], deck: [], taken: [[], []] }), "D9");
    expect(last.pistis[1]).toEqual([]);
  });

  it("alışta masa durur; elin son kartından sonra yeni dağıtım için daha uzun durur", () => {
    const base = { deck: ["C3", "C4", "C5", "C6", "C7", "C8", "C9", "C10"] as CardId[] };
    const before = at({ ...base, hands: [["H5", "S6"], ["D9", "H8"]], pile: ["S2"] });
    expect(holdFactor(pistiGame, before, play(before, "H5"))).toBe(0);
    const taking = at({ ...base, hands: [["H5", "S6"], ["D9"]], pile: ["S2", "C5"] });
    expect(holdFactor(pistiGame, taking, play(taking, "H5"))).toBe(1);
    const lastCard = at({ ...base, hands: [[], ["D9"]], turn: 1, pile: ["S2"] });
    expect(holdFactor(pistiGame, lastCard, play(lastCard, "D9"))).toBeGreaterThan(1);
    const lastTake = at({ ...base, hands: [[], ["D2"]], turn: 1, pile: ["S2"] });
    expect(holdFactor(pistiGame, lastTake, play(lastTake, "D2"))).toBeGreaterThan(holdFactor(pistiGame, lastCard, play(lastCard, "D9")));
  });

  it.each(["easy", "medium", "hard"] as const)("%s: başka kartı varken valeyi boş yere atmaz", (level) => {
    for (let seed = 1; seed <= 200; seed++) {
      const state = at({ hands: [["S11", "H4", "D7", "C9"], ["D2", "D3", "D4", "D5"]], pile: [], seen: [], rng: seed });
      let n = seed;
      const random = () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
      expect(decidePisti(pistiGame.viewFor(state, 0), level, random).card).not.toBe("S11");
    }
  });

  it.each(["easy", "medium", "hard"] as const)("%s: pişti fırsatını kaçırmaz (vale yerine aynı kartla alır)", (level) => {
    for (let seed = 1; seed <= 200; seed++) {
      const deck = ["C3", "C4", "C5", "C6", "C7", "C8", "C9", "C10"] as CardId[];
      const state = at({ hands: [["S11", "H4", "D9", "C6"], ["D2", "D3", "D4", "D5"]], pile: ["S9"], seen: ["S9"], deck, rng: seed });
      let n = seed;
      const random = () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
      expect(decidePisti(pistiGame.viewFor(state, 0), level, random).card).toBe("D9");
    }
  });

  it("el puanı: kart puanları + çoğunluk 3 + piştiler; eşitlikte çoğunluk yok", () => {
    const end = play(at({ hands: [["H13"], []], pile: [], deck: [], taken: [["C2", "D10", "S11", "H3"], ["S14"]], pistis: [[10], []], lastCapturer: 1, scores: [0, 0] }), "H13");
    expect(end.result!.deltas).toEqual([2 + 3 + 1 + 3 + 10, 1]);
    const tie = play(at({ hands: [["H13"], []], pile: [], deck: [], taken: [["C3"], ["S4", "H13"]], lastCapturer: 0 }), "H13");
    expect(tie.result!.deltas).toEqual([0, 0]);
  });

  it("eşli: takımın kartları birlikte sayılır, iki eşe de yazılır", () => {
    const end = play(at({ hands: [["H13"], [], [], []], pile: [], deck: [], taken: [["S11"], ["C3"], ["H14"], []], lastCapturer: 0 }, 4), "H13");
    expect(end.result!.deltas).toEqual([2 + 3, 0, 2 + 3, 0]);
    expect(pistiGame.partnered!(RULES, 4)).toBe(true);
    // Ayar gelmeden önce kayıtlı 4 kişilik oyun eşli sürer.
    expect(pistiGame.partnered!({ target: 151 } as PistiRules, 4)).toBe(true);
    expect(pistiGame.partnered!(RULES, 2)).toBe(false);
  });

  it("4 kişi tekli: herkes kendi adına; kart puanı, çoğunluk ve pişti yalnız alanın", () => {
    const SOLO: PistiRules = { ...RULES, mode: "solo" };
    expect(pistiGame.partnered!(SOLO, 4)).toBe(false);
    const state = { ...pistiGame.create(SOLO, 4, 3), turn: 0, hidden: 0, hands: [["H13"], [], [], []] as CardId[][], pile: [], deck: [], taken: [["S11"], ["C3", "C4", "C5"], ["H14"], []] as CardId[][], pistis: [[], [], [10], []], lastCapturer: 2 };
    expect(pistiGame.viewFor(state, 0).partners).toBe(false);
    const end = play(state, "H13");
    expect(end.result!.deltas).toEqual([1, 3, 1 + 10, 0]);
    expect(end.result!.winner).toBe(2);
    expect(end.result!.notes.map((n) => n.code)).toContain("pointsOwn");
    // Biri hedefe ulaşınca tek başına kazanır.
    expect(play({ ...state, scores: [0, 0, 145, 0] }, "H13")).toMatchObject({ phase: "over", winners: [2] });
  });

  it("hedefe ulaşan olunca oyun biter; en çok puan kazanır", () => {
    const end = play(at({ hands: [["H13"], []], pile: [], deck: [], taken: [["S11", "C4"], []], scores: [150, 20], lastCapturer: 0 }), "H13");
    expect(end).toMatchObject({ phase: "over", winners: [0] });
  });

  it.each([
    [2, "partners"],
    [4, "partners"],
    [4, "solo"],
  ])("%i kişi (%s) botlarla oyun biter, kart sayısı korunur", (players, mode) => {
    for (let seed = 1; seed <= 8; seed++) playOut(pistiGame, { rules: { mode, target: 51 }, players, seed, levels: ["hard", "easy", "medium", "easy"], check: checkCards });
  });

  it("görüş başkasının elini, desteyi ve kapalı kartları sızdırmaz", () => {
    const state = pistiGame.create(RULES, 2, 9);
    expectNoLeak(pistiGame, state, (copy: PistiState, seat) => {
      copy.rng ^= 777;
      const other = 1 - seat;
      const pool = [...copy.hands[other]!, ...copy.deck, ...copy.pile.slice(0, 3)].reverse();
      copy.hands[other] = pool.splice(0, 4);
      copy.pile = [...pool.splice(0, 3), copy.pile[3]!];
      copy.deck = pool;
    });
  });
});
