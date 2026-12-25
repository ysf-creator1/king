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
  while (s.phase === "play") s = batakGame.apply(s, batakGame.acting(s)[0]!, { type: "play", card: s.hands[s.turn]![0]! });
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
  it("ihale tutarsa aldığı kadar +, batarsa −ihale; diğerleri aldığı kadar; hiç alamayan ihale kadar eksi", () => {
    const set = { declarer: 0, contract: 6 };
    expect(finish(ending({}, [5, 4, 3, 0], set)).result!.deltas).toEqual([6, 4, 3, -6]);
    expect(finish(ending({}, [4, 5, 3, 0], set)).result).toMatchObject({ deltas: [-6, 5, 3, -6], winner: null });
    expect(finish(ending({ zeroPenalty: false }, [5, 4, 3, 0], set)).result!.deltas).toEqual([6, 4, 3, 0]);
    // 6 deyip 8 alan 8 yazar.
    expect(finish(ending({}, [7, 2, 3, 0], set)).result!.deltas).toEqual([8, 2, 3, -6]);
  });

  it("eşli: el ve puan takımın", () => {
    const set = { declarer: 2, contract: 8 };
    expect(finish(ending({ mode: "partners" }, [3, 5, 4, 0], set)).result!.deltas).toEqual([8, 5, 8, 5]);
    expect(finish(ending({ mode: "partners" }, [2, 6, 4, 0], set)).result!.deltas).toEqual([-8, 6, -8, 6]);
    // Fazladan alınan el de yazılır; hiç alamayan takım ihale kadar eksi (ayar kapalıysa 0).
    expect(finish(ending({ mode: "partners" }, [5, 3, 4, 0], set)).result!.deltas).toEqual([10, 3, 10, 3]);
    expect(finish(ending({ mode: "partners" }, [6, 0, 6, 0], set)).result!.deltas).toEqual([13, -8, 13, -8]);
    expect(finish(ending({ mode: "partners", zeroPenalty: false }, [6, 0, 6, 0], set)).result!.deltas).toEqual([13, 0, 13, 0]);
  });

  it("söz tutulunca ve batak kesinleşince bir kez duyurulur (eşlide takımın eliyle); koz maçada duyuru yok", () => {
    for (const mode of ["auction", "partners", "spades"] as const) {
      const seen = new Set<string>();
      for (let seed = 1; seed <= 40; seed++) {
        const news: string[] = [];
        let last = 0;
        const { state } = playOut(batakGame, {
          rules: { ...RULES, mode, minBid: mode === "partners" ? 8 : 5 },
          players: 4,
          seed,
          levels: ["easy"],
          rounds: 1,
          check: (s: BatakState) => {
            for (const e of s.events) {
              if (e.id <= last || (e.type !== "kept" && e.type !== "sunk")) continue;
              news.push(e.type);
              expect(e).toMatchObject({ seat: s.declarer, value: s.contract });
            }
            last = s.eventId;
          },
        });
        expect(news).toEqual(mode === "spades" ? [] : [state.result!.notes[0]!.code === "made" ? "kept" : "sunk"]);
        news.forEach((n) => seen.add(n));
      }
      expect([...seen].sort()).toEqual(mode === "spades" ? [] : ["kept", "sunk"]);
    }
  });

  it("koz maça: herkes kendi sözünü tutar", () => {
    const done = finish(ending({ mode: "spades" }, [2, 4, 3, 3], { bids: [3, 5, 2, 3], declarer: null, contract: null }));
    expect(done.result).toMatchObject({ deltas: [3, -5, 2, 3], winner: null });
  });

  it("koz maça: sözünden 3 ya da daha fazla alan da batar, 2 fazlası batırmaz", () => {
    const spades = (tricks: number[], bids: number[]) => finish(ending({ mode: "spades" }, tricks, { bids, declarer: null, contract: null })).result!;
    const two = spades([4, 4, 3, 1], [3, 1, 3, 1]);
    expect(two.deltas).toEqual([3, -1, 3, 1]);
    expect(two.notes.map((n) => n.code)).toEqual(["kept", "over", "kept", "kept"]);
    expect(spades([5, 4, 2, 1], [3, 4, 4, 1])).toMatchObject({ deltas: [-3, 4, -4, 1], notes: [{ code: "over", seat: 0, n: 3 }, { code: "kept" }, { code: "missed" }, { code: "kept" }] });
  });

  it("seçilen el sayısında biter; en çok puan kazanır", () => {
    const state = ending({ rounds: 5 }, [5, 4, 3, 0], { declarer: 0, contract: 6, round: 4, scores: [1, 20, 0, 0] });
    expect(finish(state)).toMatchObject({ phase: "over", winners: [1], scores: [7, 24, 3, -6] });
    const next = batakGame.next(finish({ ...state, round: 1 }));
    expect(next).toMatchObject({ phase: "play", round: 2, dealer: 0, turn: 1, step: "bid" });
  });
});

describe("eşli batakta açık el", () => {
  /** 0 ihaleyi 8 ile alır, koz maça: 2'nin eli yere açılır. */
  const opened = (seed = 3) => batakGame.apply(bid(start({ mode: "partners", minBid: 8 }, seed), 8, PASS, PASS, PASS), 0, { type: "trump", suit: "S" });

  it("koz söylenince ihalecinin eşinin elini herkes görür; ihale sürerken ve öbür türlerde kapalı", () => {
    const before = bid(start({ mode: "partners", minBid: 8 }), 8, PASS, PASS, PASS);
    expect(batakGame.viewFor(before, 1)).toMatchObject({ openSeat: null, openHand: [] });
    const state = opened();
    expect(state.events.at(-1)).toMatchObject({ type: "handOpen", seat: 2 });
    for (const seat of [0, 1, 2, 3]) {
      const view = batakGame.viewFor(state, seat);
      expect(view.openSeat).toBe(2);
      expect([...view.openHand].sort()).toEqual([...state.hands[2]!].sort());
    }
    const solo = batakGame.apply(bid(start(), 5, PASS, PASS, PASS), 0, { type: "trump", suit: "S" });
    expect(batakGame.viewFor(solo, 1)).toMatchObject({ openSeat: null, openHand: [] });
    expect(solo.events.some((e) => e.type === "handOpen")).toBe(false);
  });

  it("ilk eli ihaleci kendi elinden açar; eşinin sırasında da kartı o seçer, eşi oynayamaz", () => {
    let state = opened();
    const play = (seat: number) => {
      const card = playableCards(batakGame.viewFor(state, seat))[0]!;
      state = batakGame.apply(state, seat, { type: "play", card });
      return card;
    };
    expect(state.turn).toBe(0);
    play(0);
    play(1);
    expect(state.turn).toBe(2);
    expect(batakGame.acting(state)).toEqual([0]);
    expect(playableCards(batakGame.viewFor(state, 2))).toEqual([]);
    const choices = playableCards(batakGame.viewFor(state, 0));
    expect(choices.every((card) => state.hands[2]!.includes(card))).toBe(true);
    expect(() => batakGame.apply(state, 2, { type: "play", card: choices[0]! })).toThrow(IllegalMove);
    expect(() => batakGame.apply(state, 0, { type: "play", card: state.hands[0]![0]! })).toThrow(IllegalMove);
    const card = play(0);
    expect(state.trick.at(-1)).toEqual({ seat: 2, card });
    expect(state.turn).toBe(3);
  });

  it("açık el dışında hiçbir el sızmaz", () => {
    expectNoLeak(batakGame, opened(), (copy: BatakState, seat) => {
      copy.rng ^= 12345;
      const hidden = [0, 1, 3].filter((s) => s !== seat);
      const pool = hidden.flatMap((s) => copy.hands[s]!).reverse();
      for (const s of hidden) copy.hands[s] = pool.splice(0, 13);
    });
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
