import type { CardId } from "@king/engine";
import { describe, expect, it } from "vitest";
import { IllegalMove, defaultRules } from "../src/core";
import { chooseBury } from "../src/uclubatak/ai";
import { ucluBatakGame, type UcluBatakState } from "../src/uclubatak/game";
import { UCLU_BATAK_FIELDS, ucluBatakLowest, type UcluBatakMove, type UcluBatakRules } from "../src/uclubatak/view";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<UcluBatakRules>(UCLU_BATAK_FIELDS);
const start = (rules: Partial<UcluBatakRules> = {}, seed = 4) => ucluBatakGame.create({ ...RULES, ...rules }, 3, seed);
/** Sıradakiler bu hamleleri art arda yapar. */
const run = (state: UcluBatakState, ...moves: UcluBatakMove[]) => moves.reduce((s, move) => ucluBatakGame.apply(s, s.turn, move), state);
const bid = (n: number): UcluBatakMove => ({ type: "bid", bid: n });
const buryFirst = (state: UcluBatakState): UcluBatakMove => ({ type: "bury", cards: state.hands[state.turn]!.slice(0, 4) });

function checkCards(state: UcluBatakState): void {
  const all = [...state.hands.flat(), ...state.kitty, ...state.buried, ...state.trick.map((p) => p.card), ...state.history.flatMap((t) => t.plays.map((p) => p.card))];
  expect(all).toHaveLength(52);
  expect(new Set(all).size).toBe(52);
}

describe("Gömmeli Batak", () => {
  it("dağıtım: 16'şar kart, dipte 4 kapalı; ihale dağıtanın sağından başlar", () => {
    const state = start();
    checkCards(state);
    expect(state.hands.map((h) => h.length)).toEqual([16, 16, 16]);
    expect(state.kitty).toHaveLength(4);
    expect(state.turn).toBe((state.dealer + 1) % 3);
    for (const seat of [0, 1, 2]) expect(ucluBatakGame.viewFor(state, seat)).toMatchObject({ dip: [], buried: [], dipOnTable: true });
  });

  it("ihale: her söz öncekinden büyük; pas diyen bir daha konuşmaz; son kalan alır", () => {
    let state = start();
    const first = state.turn;
    expect(ucluBatakLowest(state)).toBe(7);
    expect(() => run(state, bid(6))).toThrow(IllegalMove);
    state = run(state, bid(7), bid(0));
    expect(() => run(state, bid(7))).toThrow(IllegalMove);
    state = run(state, bid(8));
    expect(state.turn).toBe(first);
    state = run(state, bid(0));
    expect(state).toMatchObject({ step: "trump", declarer: (first + 2) % 3, turn: (first + 2) % 3, contract: 8 });
  });

  it("16 diyen hemen alır; herkes geçerse ilk konuşana en düşüğün bir eksiği kalır", () => {
    const state = start();
    expect(run(state, bid(16))).toMatchObject({ step: "trump", declarer: state.turn, contract: 16 });
    for (const minBid of [6, 7, 8]) {
      const s = start({ minBid });
      expect(run(s, bid(0), bid(0), bid(0))).toMatchObject({ step: "trump", declarer: s.turn, contract: minBid - 1 });
    }
  });

  it("açık ayarı: koz söylenince dip açılır, alınır, dört kart indirilir, eli ihaleci açar", () => {
    let state = run(start({ open: true }), bid(16), { type: "trump", suit: "H" });
    const me = state.declarer!;
    const other = (me + 1) % 3;
    expect(state.step).toBe("take");
    expect(ucluBatakGame.viewFor(state, me).dip).toEqual(state.kitty);
    expect(ucluBatakGame.viewFor(state, other).dip).toEqual([]);
    state = run(state, { type: "take" });
    expect(state.hands[me]).toHaveLength(20);
    const [a, b] = state.hands[me]!;
    expect(() => run(state, { type: "bury", cards: [a!, b!] })).toThrow(IllegalMove);
    expect(() => run(state, { type: "bury", cards: [...state.hands[me]!.slice(0, 3), state.hands[other]![0]!] })).toThrow(IllegalMove);
    state = run(state, buryFirst(state));
    checkCards(state);
    expect(state).toMatchObject({ step: "play", turn: me });
    expect(state.hands[me]).toHaveLength(16);
    expect(ucluBatakGame.viewFor(state, me).buried).toHaveLength(4);
    expect(ucluBatakGame.viewFor(state, other).buried).toEqual([]);
  });

  it("olağan oyun: dört kart görmeden indirilir, sonra yerdekiler gelir; yalnız ihaleci görür", () => {
    let state = run(start(), bid(16), { type: "trump", suit: "H" });
    const me = state.declarer!;
    expect(state.step).toBe("bury");
    for (const seat of [0, 1, 2]) expect(ucluBatakGame.viewFor(state, seat)).toMatchObject({ dip: [], dipOnTable: true });
    expect(state.hands[me]).toHaveLength(16);
    const dip = state.kitty;
    state = run(state, buryFirst(state));
    checkCards(state);
    expect(state.step).toBe("play");
    expect(state.hands[me]).toEqual(expect.arrayContaining(dip));
    expect(ucluBatakGame.viewFor(state, me).dip).toEqual(dip);
    for (const other of [(me + 1) % 3, (me + 2) % 3]) expect(ucluBatakGame.viewFor(state, other)).toMatchObject({ dip: [], buried: [], dipOnTable: false });
  });

  it("puan: tutan +söz, batan −söz; öbürleri aldığı el, hiç alamayan −söz", () => {
    const last = (tricks: number[]): UcluBatakState => ({
      ...start(),
      step: "play",
      declarer: 0,
      contract: 8,
      trump: "S",
      turn: 0,
      tricks,
      hands: [["S14"], ["H2"], ["H3"]] as CardId[][],
    });
    const play = (s: UcluBatakState) => run(s, { type: "play", card: "S14" }, { type: "play", card: "H2" }, { type: "play", card: "H3" });
    expect(play(last([7, 5, 3])).result).toMatchObject({ deltas: [8, 5, 3], winner: 0 });
    expect(play(last([6, 5, 4])).result).toMatchObject({ deltas: [-8, 5, 4], winner: null });
    const zero = play(last([7, 8, 0]));
    expect(zero.result!.deltas).toEqual([8, 8, -8]);
    expect(zero.result!.notes).toContainEqual({ code: "zero", seat: 2, n: 8 });
  });

  it("söz tutulunca ve batak kesinleşince bir kez duyurulur", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const news: string[] = [];
      let last = 0;
      const { state } = playOut(ucluBatakGame, {
        rules: RULES,
        players: 3,
        seed,
        levels: ["easy"],
        rounds: 1,
        check: (s: UcluBatakState) => {
          for (const e of s.events) if (e.id > last && (e.type === "kept" || e.type === "sunk")) news.push(e.type);
          last = s.eventId;
        },
      });
      expect(news).toEqual([state.result.notes[0].code === "made" ? "kept" : "sunk"]);
      seen.add(news[0]!);
    }
    expect([...seen].sort()).toEqual(["kept", "sunk"]);
  });

  it("görüş: eller, dip ve gömülenler sızmaz", () => {
    const seen = (state: UcluBatakState) =>
      expectNoLeak(ucluBatakGame, state, (copy, seat) => {
        copy.rng = 99;
        copy.hands.forEach((h: string[], s: number) => {
          if (s !== seat) h.fill("C2");
        });
        const mine = seat === copy.declarer;
        if (!mine) copy.buried = copy.buried.map(() => "C2");
        if (!mine || (copy.kitty.length > 0 && copy.step !== "take")) {
          copy.dip = ["C2", "C3", "C4", "C5"];
          copy.kitty = copy.kitty.map(() => "C2");
        }
      });
    for (const open of [false, true]) {
      let state = start({ open });
      seen(state);
      state = run(state, bid(16));
      seen(state);
      state = run(state, { type: "trump", suit: "C" });
      seen(state);
      if (open) state = run(state, { type: "take" });
      seen(state);
      state = run(state, buryFirst(state));
      seen(state);
    }
  });

  it("gömme: koz ve aslar elde kalır, kısa renk boşalır", () => {
    const hand = ["S14", "S9", "S2", "H14", "H3", "D4", "D7", "C13", "C12", "C8", "C6"] as CardId[];
    expect(chooseBury(hand, "S").sort()).toEqual(["C6", "D4", "D7", "H3"].sort());
  });

  it("bozuk hamle okunmaz", () => {
    expect(ucluBatakGame.parseMove({ type: "take", x: 1 })).toEqual({ type: "take" });
    for (const bad of [null, { type: "nope" }, bid(17), { type: "bury", cards: ["S2", "S2", "S3", "S4"] }, { type: "bury", cards: ["S2"] }, { type: "trump", suit: "X" }]) expect(ucluBatakGame.parseMove(bad)).toBeNull();
  });

  for (const open of [false, true]) {
    it(`oyun sonuna kadar oynanır (${open ? "açık" : "olağan"})`, { timeout: 60_000 }, () => {
      const { state } = playOut(ucluBatakGame, { rules: { ...RULES, open, rounds: 3 }, players: 3, seed: 7, levels: ["easy", "medium", "hard"], check: checkCards });
      expect(state.phase).toBe("over");
      for (const seat of [0, 1, 2]) expect(ucluBatakGame.viewFor(state, seat)).toMatchObject({ dip: state.dip, buried: state.buried });
    });
  }
});
