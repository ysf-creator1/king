import { createRandom } from "@king/engine";
import { describe, expect, it } from "vitest";
import { IllegalMove, defaultRules, parseRules } from "../src/core";
import { okeyGame, type OkeyState } from "../src/okey/game";
import { OKEY_FIELDS, finishGroups, finishingTiles, type OkeyRules } from "../src/okey/view";
import { KINDS, TILE_COUNT, kindFrom, kindOf, okeyFor } from "../src/tiles/tiles";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<OkeyRules>(OKEY_FIELDS);
const id = (color: number, number: number, copy = 0) => kindFrom(color, number) + copy * KINDS;

function checkTiles(state: OkeyState): void {
  const all = [state.indicator, ...state.pile, ...state.hands.flat(), ...state.discards.flat(), ...(state.reveal && state.phase !== "play" ? [] : [])];
  expect(new Set(all).size).toBe(TILE_COUNT);
  expect(all).toHaveLength(TILE_COUNT);
  if (state.phase === "play") state.hands.forEach((h, i) => expect(h).toHaveLength(i === state.turn && state.step === "discard" ? 15 : 14));
}

/** 0. oyuncunun eli ve atacağı taş belli bir durum. */
function rigged(hand: number[], rules: Partial<OkeyRules> = {}, indicator = id(1, 5)): OkeyState {
  const state = okeyGame.create({ ...RULES, ...rules }, 4, 1);
  const rest = Array.from({ length: TILE_COUNT }, (_, i) => i).filter((t) => !hand.includes(t) && t !== indicator);
  state.indicator = indicator;
  state.hands = [hand, rest.splice(0, 14), rest.splice(0, 14), rest.splice(0, 14)];
  state.pile = rest;
  state.turn = state.starter = 0;
  state.step = "discard";
  return state;
}
const RUNS = [1, 2, 3, 4, 5].map((n) => id(0, n)).concat([9, 10, 11, 12].map((n) => id(2, n)), [id(0, 8), id(1, 8), id(2, 8)], [id(3, 1), id(3, 2)]);

describe("okey motoru", () => {
  it("dağıtım: 15/14 taş, okey göstergenin bir fazlası, taşlar eksiksiz", () => {
    const state = okeyGame.create(RULES, 4, 7);
    checkTiles(state);
    expect(okeyGame.viewFor(state, 0).okey).toBe(okeyFor(state.indicator));
    expect(okeyGame.viewFor(state, 0).pileCount).toBe(106 - 1 - 57);
  });

  it("sırası olmayan ya da yanlış adımdaki hamle reddedilir", () => {
    const state = okeyGame.create(RULES, 4, 7);
    const other = (state.turn + 1) % 4;
    expect(() => okeyGame.apply(state, other, { type: "draw", from: "pile" })).toThrow(IllegalMove);
    expect(() => okeyGame.apply(state, state.turn, { type: "draw", from: "pile" })).toThrow(IllegalMove);
    expect(() => okeyGame.apply(state, state.turn, { type: "discard", tile: state.pile[0]! })).toThrow(IllegalMove);
    expect(() => okeyGame.apply(state, state.turn, { type: "finish", tile: state.hands[state.turn]![0]! })).toThrow(IllegalMove);
  });

  it("yerden ve soldan alma; soldaki taş herkesin gördüğü listeye girer", () => {
    let state = okeyGame.create(RULES, 4, 7);
    const first = state.turn;
    const tile = state.hands[first]![0]!;
    state = okeyGame.apply(state, first, { type: "discard", tile });
    const second = (first + 1) % 4;
    expect(state).toMatchObject({ turn: second, step: "draw" });
    state = okeyGame.apply(state, second, { type: "draw", from: "left" });
    expect(state.hands[second]).toContain(tile);
    expect(state.discards[first]).toEqual([]);
    expect(okeyGame.viewFor(state, first).taken[second]).toEqual([tile]);
    // Çekilen taşı yalnız çeken görür.
    expect(okeyGame.viewFor(state, second).drawn).toBe(tile);
    expect(okeyGame.viewFor(state, first).drawn).toBeNull();
    checkTiles(state);
  });

  it("perlerle bitiş: diğerleri 2 düşer", () => {
    const state = rigged([...RUNS.slice(0, 12), id(3, 1), id(3, 2), id(3, 3)].filter((_, i) => i !== 0).concat(id(1, 13)));
    expect(finishingTiles(okeyGame.viewFor(state, 0))).toEqual([id(1, 13)]);
    const done = okeyGame.apply(state, 0, { type: "finish", tile: id(1, 13) });
    expect(done.phase).toBe("roundOver");
    expect(done.scores).toEqual([20, 18, 18, 18]);
    expect(done.result!.deltas).toEqual([0, -2, -2, -2]);
    expect(okeyGame.viewFor(done, 2).reveal!.groups.flat()).toHaveLength(14);
  });

  it("okey atarak bitiş 4, çift 4, çift + okey 8; ayarlar kapalıyken 2 ya da geçersiz", () => {
    const wild = id(1, 6); // gösterge mavi 5
    const melds = [...[2, 3, 4, 5].map((n) => id(0, n)), ...[9, 10, 11, 12].map((n) => id(2, n)), id(0, 8), id(1, 8), id(2, 8), id(3, 1), id(3, 2), id(3, 3)];
    expect(okeyGame.apply(rigged([...melds, wild]), 0, { type: "finish", tile: wild }).scores).toEqual([20, 16, 16, 16]);
    expect(okeyGame.apply(rigged([...melds, wild], { doubleFinish: false }), 0, { type: "finish", tile: wild }).scores).toEqual([20, 18, 18, 18]);

    const pairs = [[0, 1], [0, 4], [0, 9], [2, 2], [2, 7], [3, 11], [3, 13]].flatMap(([c, n]) => [id(c!, n!), id(c!, n!, 1)]);
    const extra = id(1, 13);
    expect(okeyGame.apply(rigged([...pairs, extra]), 0, { type: "finish", tile: extra }).scores).toEqual([20, 16, 16, 16]);
    expect(okeyGame.apply(rigged([...pairs, wild]), 0, { type: "finish", tile: wild }).scores).toEqual([20, 12, 12, 12]);
    expect(() => okeyGame.apply(rigged([...pairs, extra], { pairsFinish: false }), 0, { type: "finish", tile: extra })).toThrow(IllegalMove);
    expect(finishGroups([...pairs, extra], extra, kindOf(wild), true)!.pairs).toBe(true);
  });

  it("çift seri (per de olur) çift bitiş sayılır: rakiplerden 4 düşer", () => {
    // Kırmızı 1-2-3-4 ×2, sarı 5-6-7 ×2: hem iki seri çifti hem yedi çift.
    const doubled = [[0, 1], [0, 2], [0, 3], [0, 4], [2, 5], [2, 6], [2, 7]].flatMap(([c, n]) => [id(c!, n!), id(c!, n!, 1)]);
    const extra = id(1, 13);
    expect(finishGroups([...doubled, extra], extra, kindOf(id(1, 6)), true)!.pairs).toBe(true);
    expect(okeyGame.apply(rigged([...doubled, extra]), 0, { type: "finish", tile: extra }).scores).toEqual([20, 16, 16, 16]);
    // Çift kapalıysa per bitişi.
    expect(finishGroups([...doubled, extra], extra, kindOf(id(1, 6)), false)!.pairs).toBe(false);
  });

  it("gösterge: ilk turda, bir kez; diğerleri 1 düşer; ayar kapalıyken yok", () => {
    const hand = [id(1, 5, 1), ...RUNS];
    const state = rigged(hand);
    expect(okeyGame.viewFor(state, 0).canShow).toBe(true);
    const shown = okeyGame.apply(state, 0, { type: "show" });
    expect(shown.scores).toEqual([20, 19, 19, 19]);
    expect(shown.turn).toBe(0);
    expect(() => okeyGame.apply(shown, 0, { type: "show" })).toThrow(IllegalMove);
    const later = okeyGame.apply(state, 0, { type: "discard", tile: hand[3]! });
    later.turn = 0;
    expect(okeyGame.viewFor(later, 0).canShow).toBe(false);
    expect(okeyGame.viewFor(rigged(hand, { showIndicator: false }), 0).canShow).toBe(false);
  });

  it("taş biterse el berabere; 0'a inen olunca oyun biter, en yüksek kalan kazanır", () => {
    const state = rigged([...RUNS, id(1, 13)]);
    state.pile = [];
    const drawn = okeyGame.apply(state, 0, { type: "discard", tile: id(1, 13) });
    expect(drawn).toMatchObject({ phase: "roundOver", scores: [20, 20, 20, 20] });
    const next = okeyGame.next(drawn);
    expect(next).toMatchObject({ phase: "play", round: 1, starter: 1 });

    const last = rigged([...RUNS.slice(1, 12), id(3, 1), id(3, 2), id(3, 3), id(1, 13)]);
    last.scores = [4, 2, 9, 5];
    const over = okeyGame.apply(last, 0, { type: "finish", tile: id(1, 13) });
    expect(over).toMatchObject({ phase: "over", scores: [4, 0, 7, 3], winners: [2] });
  });

  it("kurallar: eksik ya da geçersiz alan reddedilir", () => {
    expect(parseRules(OKEY_FIELDS, RULES)).toEqual(RULES);
    expect(parseRules(OKEY_FIELDS, { ...RULES, startPoints: 7 })).toBeNull();
    expect(parseRules(OKEY_FIELDS, {})).toBeNull();
    expect(parseRules(OKEY_FIELDS, { ...RULES, extra: 1 })).toEqual(RULES);
  });

  it("botlarla oyunlar biter; taşlar korunur, görüş sızdırmaz", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const rules: OkeyRules = { ...RULES, startPoints: 10, showIndicator: seed % 2 === 0, pairsFinish: seed % 3 !== 0 };
      const { state } = playOut(okeyGame, { rules, players: 4, seed, levels: ["easy", "medium"], check: checkTiles });
      expect(state.winners.length).toBeGreaterThan(0);
    }
    const state = okeyGame.create(RULES, 4, 3);
    expectNoLeak(okeyGame, state, (copy: OkeyState, seat) => {
      copy.rng = 1;
      const hidden = [...copy.pile, ...copy.hands.flatMap((h, i) => (i === seat ? [] : h))].reverse();
      copy.hands = copy.hands.map((h, i) => (i === seat ? h : hidden.splice(0, h.length)));
      copy.pile = hidden;
    });
  }, 30_000);

  it("zor, kolaydan belirgin iyi bitirir", () => {
    let hard = 0;
    let finished = 0;
    const random = createRandom(9);
    for (let i = 0; i < 80; i++) {
      const { view } = playOut(okeyGame, { rules: RULES, players: 4, seed: Math.floor(random() * 1e9), levels: i % 2 ? ["hard", "easy"] : ["easy", "hard"], rounds: 1 });
      const winner = view.result?.winner ?? null;
      if (winner === null) continue;
      finished++;
      if ((winner % 2 === 0) === (i % 2 === 1)) hard++;
    }
    expect(finished).toBeGreaterThan(60);
    expect(hard / finished).toBeGreaterThan(0.55);
  }, 60_000);
});
