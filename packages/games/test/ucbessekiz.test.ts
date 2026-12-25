import type { CardId } from "@king/engine";
import { describe, expect, it } from "vitest";
import { IllegalMove, defaultRules } from "../src/core";
import { ucBesSekizGame, type UcBesSekizState } from "../src/ucbessekiz/game";
import { UC_BES_SEKIZ_FIELDS, exchangesFor, returnFor, targetOf, type UcBesSekizRules } from "../src/ucbessekiz/view";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<UcBesSekizRules>(UC_BES_SEKIZ_FIELDS);

function checkCards(state: UcBesSekizState): void {
  const all = [...state.hands.flat(), ...state.kitty, ...state.buried, ...state.trick.map((p) => p.card), ...state.history.flatMap((t) => t.plays.map((p) => p.card))];
  expect(all).toHaveLength(52);
  expect(new Set(all).size).toBe(52);
}

describe("3-5-8", () => {
  it("dağıtım: 16'şar kart, dipte 4; hedefler dağıtan 8, solu 5, öbürü 3", () => {
    const state = ucBesSekizGame.create(RULES, 3, 4);
    checkCards(state);
    expect(state.hands.map((h) => h.length)).toEqual([16, 16, 16]);
    expect(state.kitty).toHaveLength(4);
    expect(state.step).toBe("trump");
    expect(state.turn).toBe(state.dealer);
    expect([0, 1, 2].map((s) => targetOf(1, s))).toEqual([3, 8, 5]);
  });

  it("koz söyleyen dipteki kartları alır, 4 kart gömer; ilk kartı da o atar", () => {
    let state = ucBesSekizGame.create(RULES, 3, 4);
    const dealer = state.dealer;
    state = ucBesSekizGame.apply(state, dealer, { type: "trump", suit: "H" });
    expect(state.hands[dealer]).toHaveLength(20);
    expect(() => ucBesSekizGame.apply(state, dealer, { type: "play", card: state.hands[dealer]![0]! })).toThrow(IllegalMove);
    for (let i = 0; i < 4; i++) {
      checkCards(state);
      state = ucBesSekizGame.apply(state, dealer, { type: "discard", card: state.hands[dealer]![0]! });
    }
    expect(state.buried).toHaveLength(4);
    expect(state.step).toBe("play");
    expect(state.turn).toBe(dealer);
    expect(ucBesSekizGame.viewFor(state, dealer).buried).toHaveLength(4);
    expect(ucBesSekizGame.viewFor(state, (dealer + 1) % 3).buried).toEqual([]);
  });

  it("renge uymak, büyütmek ve kozlamak zorunlu; koz kırılmadan da açılır", () => {
    const base: UcBesSekizState = { ...ucBesSekizGame.create(RULES, 3, 4), step: "play", trump: "S", turn: 1, trick: [{ seat: 0, card: "H10" }] };
    const state: UcBesSekizState = { ...base, hands: [["C2"], ["H2", "H14", "S3", "D4"], ["C3"]] as CardId[][] };
    expect(() => ucBesSekizGame.apply(state, 1, { type: "play", card: "S3" })).toThrow(IllegalMove);
    expect(() => ucBesSekizGame.apply(state, 1, { type: "play", card: "H2" })).toThrow(IllegalMove);
    expect(ucBesSekizGame.apply(state, 1, { type: "play", card: "H14" }).trick).toHaveLength(2);
    // Geçemeyen istediği kupayı atar.
    const small: UcBesSekizState = { ...base, hands: [["C2"], ["H2", "H9", "S3"], ["C3"]] as CardId[][] };
    expect(ucBesSekizGame.apply(small, 1, { type: "play", card: "H2" }).trick).toHaveLength(2);
    const noHearts: UcBesSekizState = { ...base, hands: [["C2"], ["D4", "S3"], ["C3"]] as CardId[][] };
    expect(() => ucBesSekizGame.apply(noHearts, 1, { type: "play", card: "D4" })).toThrow(IllegalMove);
    expect(ucBesSekizGame.apply(noHearts, 1, { type: "play", card: "S3" }).trick).toHaveLength(2);
    const free: UcBesSekizState = { ...base, hands: [["C2"], ["D4", "C9"], ["C3"]] as CardId[][] };
    expect(ucBesSekizGame.apply(free, 1, { type: "play", card: "D4" }).trick).toHaveLength(2);
    const lead: UcBesSekizState = { ...base, trick: [], hands: [["C2"], ["S3", "D4"], ["C3"]] as CardId[][] };
    expect(ucBesSekizGame.apply(lead, 1, { type: "play", card: "S3" }).trick).toHaveLength(1);
  });

  it("değişim: fazla alan eksik alana fark kadar kart verir; karşılığı o rengin en büyüğü", () => {
    expect(exchangesFor([2, -2, 0], 0)).toEqual([{ from: 0, to: 1 }, { from: 0, to: 1 }]);
    expect(exchangesFor([3, -1, -2], 2)).toEqual([{ from: 0, to: 1 }, { from: 0, to: 2 }, { from: 0, to: 2 }]);
    expect(exchangesFor([1, 1, -2], 0)).toEqual([{ from: 1, to: 2 }, { from: 0, to: 2 }]);
    expect(returnFor(["H5", "H12", "S14"] as CardId[], "H3")).toBe("H12");
    expect(returnFor(["H5", "S14"] as CardId[], "H13")).toBe("H13");
    expect(returnFor(["S14"] as CardId[], "H3")).toBe("H3");
  });

  it("değişim hamlesi elleri değiştirir; kartları yalnız ikisi görür", () => {
    const fresh = ucBesSekizGame.create(RULES, 3, 4);
    const state: UcBesSekizState = { ...fresh, step: "give", turn: 0, exchanges: [{ from: 0, to: 1 }], hands: [["H3", "C2"], ["H5", "H12", "S14"], ["D2"]] as CardId[][] };
    const after = ucBesSekizGame.apply(state, 0, { type: "give", card: "H3" });
    expect([...after.hands[0]!].sort()).toEqual(["C2", "H12"]);
    expect([...after.hands[1]!].sort()).toEqual(["H3", "H5", "S14"]);
    expect(after.step).toBe("trump");
    expect(ucBesSekizGame.viewFor(after, 1).lastSwap).toEqual({ from: 0, to: 1, gave: "H3", got: "H12" });
    expect(ucBesSekizGame.viewFor(after, 2).lastSwap).toEqual({ from: 0, to: 1, gave: null, got: null });
    expect(() => ucBesSekizGame.apply(state, 0, { type: "give", card: "D2" })).toThrow(IllegalMove);
  });

  it("puan: alınan el eksi hedef; sonraki dağıtımda değişim (ayar açıkken)", () => {
    for (const exchange of [true, false]) {
      const { state } = playOut(ucBesSekizGame, { rules: { ...RULES, exchange }, players: 3, seed: 21, levels: ["medium"], rounds: 1, check: checkCards });
      expect(state.phase).toBe("roundOver");
      expect(state.result.deltas).toEqual(state.tricks.map((n: number, s: number) => n - targetOf(state.dealer, s)));
      expect(state.tricks.reduce((a: number, b: number) => a + b, 0)).toBe(16);
      const next = ucBesSekizGame.next(state);
      const expected = exchange ? exchangesFor(state.result.deltas, next.dealer) : [];
      expect(next.exchanges).toEqual(expected);
      expect(next.step).toBe(expected.length > 0 ? "give" : "trump");
    }
  });

  it("görüş: başkasının eli, dip ve gömülenler sızmaz", () => {
    let state = ucBesSekizGame.create(RULES, 3, 8);
    state = ucBesSekizGame.apply(state, state.dealer, { type: "trump", suit: "C" });
    state = ucBesSekizGame.apply(state, state.dealer, { type: "discard", card: state.hands[state.dealer]![0]! });
    expectNoLeak(ucBesSekizGame, state, (copy, seat) => {
      copy.rng = 99;
      copy.hands.forEach((h: string[], s: number) => {
        if (s !== seat) h.reverse();
      });
      if (seat !== copy.dealer) copy.buried = ["C2"];
      copy.kitty = [...copy.kitty].reverse();
    });
  });

  for (const rounds of [3, 6, 9]) {
    it(`${rounds} dağıtım sonuna kadar oynanır`, { timeout: 60_000 }, () => {
      const { state } = playOut(ucBesSekizGame, { rules: { ...RULES, rounds }, players: 3, seed: rounds, levels: ["easy", "medium", "hard"], check: checkCards });
      expect(state.phase).toBe("over");
      expect(state.scores.reduce((a: number, b: number) => a + b, 0)).toBe(0);
    });
  }
});
