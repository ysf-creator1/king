import type { CardId } from "@king/engine";
import { describe, expect, it } from "vitest";
import { IllegalMove, defaultRules } from "../src/core";
import { papazGame, type PapazState } from "../src/papaz/game";
import { PAPAZ, PAPAZ_FIELDS, withoutPairs, type PapazRules } from "../src/papaz/view";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<PapazRules>(PAPAZ_FIELDS);

function at(set: Partial<PapazState>, players = 3): PapazState {
  return { ...papazGame.create(RULES, players, 5), turn: 0, out: [], ...set };
}

describe("papaz kimde", () => {
  it("destede tek papaz var; dağıtımda çiftler atılır", () => {
    for (const players of [2, 3, 4]) {
      for (let seed = 1; seed < 20; seed++) {
        const state = papazGame.create(RULES, players, seed);
        const all = state.hands.flat();
        expect(all.filter((c) => c.endsWith("13"))).toEqual([PAPAZ]);
        expect(new Set(all).size).toBe(all.length);
        for (const hand of state.hands) expect(withoutPairs(hand)).toHaveLength(hand.length);
      }
    }
    expect(withoutPairs(["H5", "S5", "C5", "D9", "H9", "C2"] as CardId[])).toEqual(["H5", "C2"]);
  });

  it("önceki oyuncudan çeker; eşi varsa ikisini atar, yoksa eline alır; sıra sonrakine geçer", () => {
    const state = at({ hands: [["H5", "C7"], ["S13", "H2"], ["S5", "D9"]] as CardId[][] });
    const pair = papazGame.apply(state, 0, { type: "draw", index: 0 });
    expect(pair.hands[0]).toEqual(["C7"]);
    expect(pair.lastDraw).toEqual({ from: 2, to: 0, pair: 5, paired: ["S5", "H5"] });
    // Atılan çift herkese açık; masa bekler (rakip hemen çekmez).
    expect(papazGame.viewFor(pair, 1).lastDraw?.paired).toEqual(["S5", "H5"]);
    expect(papazGame.holds?.(state, pair)).toBe(true);
    expect(pair.turn).toBe(1);
    // Sıradaki, az önce çekenden çeker.
    expect(papazGame.viewFor(pair, 1).target).toBe(0);
    const keep = papazGame.apply(state, 0, { type: "draw", index: 1 });
    expect(keep.lastDraw?.paired).toBeNull();
    expect(papazGame.holds?.(state, keep)).toBe(false);
    expect([...keep.hands[0]!].sort()).toEqual(["C7", "D9", "H5"]);
    expect(papazGame.viewFor(keep, 0).got).toBe("D9");
    expect(papazGame.viewFor(keep, 2).lost).toBe("D9");
    expect(papazGame.viewFor(keep, 1).got).toBeNull();
    expect(papazGame.viewFor(keep, 1).lost).toBeNull();
    expect(() => papazGame.apply(state, 1, { type: "draw", index: 0 })).toThrow(IllegalMove);
    expect(() => papazGame.apply(state, 0, { type: "draw", index: 5 })).toThrow(IllegalMove);
  });

  it("eli biten çıkar ve atlanır; papaz elinde kalan kaybeder", () => {
    // 0, 2'nin tek kartını çeker: 2 çıkar, sıra 1'e geçer; ondan sonra sıra yine 0'ın, 1'den çeker.
    const skip = papazGame.apply(at({ hands: [["H5", "C7"], ["S13", "C3", "D7"], ["S5"]] as CardId[][] }), 0, { type: "draw", index: 0 });
    expect(skip.out).toEqual([2]);
    expect(skip.turn).toBe(1);
    expect(papazGame.viewFor(skip, 1).target).toBe(0);
    const back = papazGame.apply(skip, 1, { type: "draw", index: 0 });
    expect(back.phase).toBe("roundOver");
    // Çeken son kartını eşleyip çıkarsa sıradaki, ondan öncekinden çeker.
    const gone = papazGame.apply(at({ hands: [["H5"], ["S13", "C3"], ["S5", "D3"]] as CardId[][] }), 0, { type: "draw", index: 0 });
    expect(gone.out).toEqual([0]);
    expect(gone.turn).toBe(1);
    expect(papazGame.viewFor(gone, 1).target).toBe(2);
    // Son eşleşme: papaz 1'de kalır.
    const end = papazGame.apply(at({ hands: [["H5"], ["S13"], ["S5"]] as CardId[][] }), 0, { type: "draw", index: 0 });
    expect(end.phase).toBe("roundOver");
    expect(end.result?.notes).toEqual([{ code: "loser", seat: 1 }]);
    expect(end.scores).toEqual([0, 1, 0]);
    const next = papazGame.next(end);
    expect(next.round).toBe(1);
    expect(next.phase).toBe("play");
  });

  it("eli başlatan el boyunca aynı kalır; eski kayıtta yoktur", () => {
    const start = papazGame.create(RULES, 4, 7);
    const first = start.turn;
    expect(papazGame.viewFor(start, 0).starter).toBe(first);
    const next = papazGame.apply(start, first, { type: "draw", index: 0 });
    expect(next.turn).not.toBe(first);
    expect(papazGame.viewFor(next, 2).starter).toBe(first);
    expect(papazGame.viewFor({ ...start, starter: undefined } as unknown as PapazState, 0).starter).toBeNull();
  });

  it("görüş: başkasının eli ve çekilen kart sızmaz", () => {
    const state = papazGame.apply(papazGame.create(RULES, 4, 9), papazGame.create(RULES, 4, 9).turn, { type: "draw", index: 0 });
    expectNoLeak(papazGame, state, (copy, seat) => {
      copy.rng = 12345;
      copy.hands.forEach((h: string[], s: number) => {
        if (s !== seat) h.reverse();
      });
      if (copy.lastDraw.from !== seat && copy.lastDraw.to !== seat) copy.lastCard = "C2";
    });
  });

  for (const players of [2, 3, 4]) {
    for (const rounds of [1, 3, 5]) {
      it(`${players} kişi, ${rounds} el sonuna kadar oynanır`, () => {
        const { state } = playOut(papazGame, { rules: { rounds }, players, seed: players * 7 + rounds, levels: ["easy", "medium", "hard"] });
        expect(state.phase).toBe("over");
        expect(state.scores.reduce((a: number, b: number) => a + b, 0)).toBe(rounds);
        expect(state.winners.length).toBeGreaterThan(0);
      });
    }
  }
});
