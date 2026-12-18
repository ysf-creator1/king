import { ALL_CARD_IDS, type CardId } from "@king/engine";
import { describe, expect, it } from "vitest";
import { batakGame, type BatakState } from "../src/batak/game";
import { BATAK_FIELDS, PASS, lowestBid, playableCards, type BatakRules } from "../src/batak/view";
import { legalCards, shownVoids, type TrickRules } from "../src/cards/tricks";
import { dealUnknown } from "../src/cards/sim";
import { IllegalMove, defaultRules } from "../src/core";
import { createRandom } from "@king/engine";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<BatakRules>(BATAK_FIELDS);
const start = (rules: Partial<BatakRules> = {}, seed = 3): BatakState => ({ ...batakGame.create({ ...RULES, ...rules }, 4, seed), dealer: 3, turn: 0 });
const bid = (state: BatakState, ...bids: number[]) => bids.reduce((s, b) => batakGame.apply(s, s.turn, { type: "bid", bid: b }), state);

function checkCards(state: BatakState): void {
  const all = [...state.hands.flat(), ...state.trick.map((p) => p.card), ...state.history.flatMap((t) => t.plays.map((p) => p.card))];
  expect(all).toHaveLength(52);
  expect(new Set(all).size).toBe(52);
  expect(state.tricks.reduce((a, b) => a + b, 0)).toBe(state.history.length);
}

/** Elin sonunu kurar: `tricks` kadar el alınmış, son el oynanıyor. */
function ending(rules: Partial<BatakRules>, tricks: number[], set: Partial<BatakState>): BatakState {
  const state = { ...start(rules), step: "play" as const, trump: "S" as const, turn: 0, ...set };
  const cards: CardId[] = ["S14", "H2", "H3", "H4"]; // son eli 0 alır
  return { ...state, tricks, hands: cards.map((c) => [c]), broken: true };
}
const finish = (state: BatakState) => {
  let s = state;
  while (s.phase === "play") s = batakGame.apply(s, s.turn, { type: "play", card: s.hands[s.turn]![0]! });
  return s;
};

describe("batak ihalesi", () => {
  it("artarak gider, geçen bir daha konuşmaz; kazanan kozu söyler ve eli açar", () => {
    let state = start();
    expect(lowestBid(batakGame.viewFor(state, 0))).toBe(5);
    expect(() => bid(state, 4)).toThrow(IllegalMove);
    state = bid(state, 5, PASS, 6);
    expect(() => bid(state, 6)).toThrow(IllegalMove);
    state = bid(state, PASS);
    expect(state.turn).toBe(0);
    state = bid(state, 7);
    expect(state.turn).toBe(2);
    state = bid(state, PASS);
    expect(state).toMatchObject({ step: "trump", turn: 0, declarer: 0, contract: 7 });
    expect(() => batakGame.apply(state, 0, { type: "play", card: state.hands[0]![0]! })).toThrow(IllegalMove);
    state = batakGame.apply(state, 0, { type: "trump", suit: "D" });
    expect(state).toMatchObject({ step: "play", turn: 0, trump: "D" });
  });

  it("herkes geçerse ilk konuşana bir eksiğiyle kalır; 13 ihaleyi bitirir", () => {
    expect(bid(start(), PASS, PASS, PASS, PASS)).toMatchObject({ step: "trump", declarer: 0, contract: 4 });
    expect(bid(start({ minBid: 8 }), PASS, PASS, PASS, PASS)).toMatchObject({ contract: 7 });
    expect(bid(start(), 5, 13)).toMatchObject({ step: "trump", declarer: 1, contract: 13 });
  });

  it("son konuşan, öncekiler geçtiyse en düşükle alabilir", () => {
    const state = bid(start(), PASS, PASS, PASS);
    expect(state.step).toBe("bid");
    expect(bid(state, 5)).toMatchObject({ step: "trump", declarer: 3, contract: 5 });
  });

  it("koz maçada herkes söyler, geçilmez, sonra ilk konuşan açar", () => {
    const state = start({ mode: "spades" });
    expect(() => bid(state, PASS)).toThrow(IllegalMove);
    expect(bid(state, 3, 1, 4, 2)).toMatchObject({ step: "play", turn: 0, trump: "S", declarer: null, bids: [3, 1, 4, 2] });
  });
});

describe("batak oynanışı", () => {
  const rules: TrickRules = { mustBeat: true, mustRuff: true, trumpBreak: true };
  const hand: CardId[] = ["S3", "S9", "H4", "H12", "D5"];
  const play = (...cards: CardId[]) => cards.map((card, seat) => ({ seat, card }));

  it("renge uyulur, geçebilen geçer; koz atılmışsa büyütmek gerekmez", () => {
    expect(legalCards(hand, { trick: play("H10"), trump: "S", broken: false, rules })).toEqual(["H12"]);
    expect(legalCards(hand, { trick: play("H13"), trump: "S", broken: false, rules })).toEqual(["H4", "H12"]);
    expect(legalCards(hand, { trick: play("H10", "S2"), trump: "S", broken: true, rules })).toEqual(["H4", "H12"]);
    expect(legalCards(hand, { trick: play("H10"), trump: "S", broken: false, rules: { ...rules, mustBeat: false } })).toEqual(["H4", "H12"]);
  });

  it("renk yoksa koz, kozda da geçebilen geçer", () => {
    expect(legalCards(hand, { trick: play("C10"), trump: "S", broken: false, rules })).toEqual(["S3", "S9"]);
    expect(legalCards(hand, { trick: play("C10", "S5"), trump: "S", broken: true, rules })).toEqual(["S9"]);
    expect(legalCards(hand, { trick: play("C10", "S11"), trump: "S", broken: true, rules })).toEqual(["S3", "S9"]);
    expect(legalCards(["H4", "D5"], { trick: play("C10"), trump: "S", broken: false, rules })).toEqual(["H4", "D5"]);
  });

  it("koz kırılmadan kozla açılmaz; yalnız koz kaldıysa açılır; ayar kapalıyken serbest", () => {
    expect(legalCards(hand, { trick: [], trump: "S", broken: false, rules })).toEqual(["H4", "H12", "D5"]);
    expect(legalCards(hand, { trick: [], trump: "S", broken: true, rules })).toEqual(hand);
    expect(legalCards(["S3"], { trick: [], trump: "S", broken: false, rules })).toEqual(["S3"]);
    expect(legalCards(hand, { trick: [], trump: "S", broken: false, rules: { ...rules, trumpBreak: false } })).toEqual(hand);
  });

  it("görünen boş renkler dağıtımda korunur", () => {
    const history = [{ plays: play("H10", "C2", "H3", "H5"), winner: 0 }];
    expect(shownVoids(4, history, [])).toEqual([[], ["H"], [], []]);
    const state = start({}, 11);
    const random = createRandom(5);
    const table = { me: 0, players: 4, hand: state.hands[0]!.filter((c) => c !== "H10").slice(0, 12), handCounts: [12, 12, 12, 12], trick: [], history, trump: null, broken: false, turn: 0, tricks: [1, 0, 0, 0], rules };
    for (let i = 0; i < 50; i++) {
      const dealt = dealUnknown(table, random);
      expect(dealt[1]![1]).toBe(0);
    }
  });
});

describe("batak puanı", () => {
  it("ihale tutarsa +, batarsa −; diğerleri aldığı kadar; hiç alamayan ihale kadar eksi", () => {
    const set = { declarer: 0, contract: 6 };
    expect(finish(ending({}, [5, 4, 3, 0], set)).result!.deltas).toEqual([6, 4, 3, -6]);
    expect(finish(ending({}, [4, 5, 3, 0], set)).result).toMatchObject({ deltas: [-6, 5, 3, -6], winner: null });
    expect(finish(ending({ zeroPenalty: false }, [5, 4, 3, 0], set)).result!.deltas).toEqual([6, 4, 3, 0]);
  });

  it("eşli: el ve puan takımın", () => {
    const set = { declarer: 2, contract: 8 };
    expect(finish(ending({ mode: "partners" }, [3, 5, 4, 0], set)).result!.deltas).toEqual([8, 5, 8, 5]);
    expect(finish(ending({ mode: "partners" }, [2, 6, 4, 0], set)).result!.deltas).toEqual([-8, 6, -8, 6]);
  });

  it("koz maça: herkes kendi sözünü tutar", () => {
    const done = finish(ending({ mode: "spades" }, [2, 4, 3, 3], { bids: [3, 5, 2, 3], declarer: null, contract: null }));
    expect(done.result).toMatchObject({ deltas: [3, -5, 2, 3], winner: null });
  });

  it("seçilen el sayısında biter; en çok puan kazanır", () => {
    const state = ending({ rounds: 5 }, [5, 4, 3, 0], { declarer: 0, contract: 6, round: 4, scores: [1, 20, 0, 0] });
    expect(finish(state)).toMatchObject({ phase: "over", winners: [1], scores: [7, 24, 3, -6] });
    const next = batakGame.next(finish({ ...state, round: 1 }));
    expect(next).toMatchObject({ phase: "play", round: 2, dealer: 0, turn: 1, step: "bid" });
  });
});

describe("batak botlarla", () => {
  const modes: Partial<BatakRules>[] = [{}, { mode: "partners" }, { mode: "spades" }, { mustBeat: false, trumpBreak: false, zeroPenalty: false, minBid: 4 }];
  it.each(modes)("kart sayısı korunur, oyun biter: %j", { timeout: 60_000 }, (over) => {
    for (let seed = 1; seed <= 12; seed++) {
      const { view } = playOut(batakGame, { rules: { ...RULES, rounds: 5, ...over }, players: 4, seed, levels: ["easy", "medium", "hard", "easy"], check: checkCards });
      expect(view.winners!.length).toBeGreaterThan(0);
    }
  });

  it("görüş başkasının elini ve rastgelelik durumunu sızdırmaz", () => {
    let state = bid(start(), 5, PASS, PASS, PASS);
    state = batakGame.apply(state, 0, { type: "trump", suit: "H" });
    expectNoLeak(batakGame, state, (copy: BatakState, seat) => {
      copy.rng ^= 12345;
      const others = [0, 1, 2, 3].filter((s) => s !== seat);
      const pool = others.flatMap((s) => copy.hands[s]!).reverse();
      for (const s of others) copy.hands[s] = pool.splice(0, 13);
    });
    const view = batakGame.viewFor(state, 0);
    expect(playableCards(view).length).toBeGreaterThan(0);
    expect(playableCards(batakGame.viewFor(state, 1))).toEqual([]);
    expect(ALL_CARD_IDS).toContain(view.hand[0]);
  });

  it("ağdan gelen hamle okunur ya da reddedilir", () => {
    expect(batakGame.parseMove({ type: "bid", bid: 6 })).toEqual({ type: "bid", bid: 6 });
    for (const bad of [null, { type: "bid", bid: 14 }, { type: "bid", bid: 5.5 }, { type: "trump", suit: "X" }, { type: "play", card: "S1" }, { type: "x" }]) expect(batakGame.parseMove(bad)).toBeNull();
  });
});
