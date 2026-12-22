import { describe, expect, it } from "vitest";
import { IllegalMove, LEVELS, defaultRules, parseRules } from "../src/core";
import { perisanGame, type PerisanState } from "../src/perisan/game";
import { PERISAN_FIELDS, multiplierFor, penaltyOf, perisanFinishingTiles, showBonusFor, tileValue, type PerisanRules } from "../src/perisan/view";
import { FAKE, KINDS, TILE_COUNT, kindFrom, okeyFor } from "../src/tiles/tiles";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<PerisanRules>(PERISAN_FIELDS);
const PARTNERS: PerisanRules = { ...RULES, mode: "partners" };
const id = (color: number, number: number, copy = 0) => kindFrom(color, number) + copy * KINDS;
// Renkler: 0 sarı, 1 mavi, 2 siyah, 3 kırmızı.
const BLACK5 = id(2, 5); // okey siyah 6: ×10, gösterge 100
const BLUE5 = id(1, 5); // okey mavi 6: ×5, gösterge 50

function checkTiles(state: PerisanState): void {
  const finished = state.reveal ? [state.reveal.discard] : [];
  const all = [state.indicator, ...state.pile, ...state.hands.flat(), ...state.discards.flat(), ...finished];
  expect(new Set(all).size).toBe(TILE_COUNT);
  expect(all).toHaveLength(TILE_COUNT);
}

/** 0. oyuncunun eli (ve istenirse diğerlerinin) belli, sıra 0'da, taş atma adımında. */
function rigged(hand: number[], options: { rules?: PerisanRules; indicator?: number; others?: number[][] } = {}): PerisanState {
  const indicator = options.indicator ?? BLACK5;
  const state = perisanGame.create(options.rules ?? RULES, 4, 1);
  const fixed = [hand, ...(options.others ?? [])];
  const rest = Array.from({ length: TILE_COUNT }, (_, i) => i).filter((t) => t !== indicator && !fixed.flat().includes(t));
  state.indicator = indicator;
  state.hands = [0, 1, 2, 3].map((seat) => fixed[seat] ?? rest.splice(0, 14));
  state.pile = rest;
  state.turn = state.starter = 0;
  state.step = "discard";
  return state;
}

/** 14 taşlık bitmiş el: sarı 2-5, siyah 9-12, 8'ler (sarı, mavi, siyah), kırmızı 1-2-3. */
const MELDS = [...[2, 3, 4, 5].map((n) => id(0, n)), ...[9, 10, 11, 12].map((n) => id(2, n)), id(0, 8), id(1, 8), id(2, 8), id(3, 1), id(3, 2), id(3, 3)];
const PAIRS = [[0, 1], [0, 4], [0, 9], [2, 2], [2, 7], [3, 11], [3, 13]].flatMap(([c, n]) => [id(c!, n!), id(c!, n!, 1)]);
/** Kalanları belli üç el (taşlar çakışmaz). Pere girmeyenler: sarı 13, mavi 12, kırmızı 10, siyah 1, sarı 7 (43); sarı 6, siyah 13, mavi 9, kırmızı 8 (36); hiç (eli bitmiş: 1000). */
const OTHERS = [
  [...[1, 2, 3].map((n) => id(1, n, 1)), ...[5, 6, 7].map((n) => id(3, n, 1)), ...[9, 10, 11].map((n) => id(0, n, 1)), id(0, 13, 1), id(1, 12, 1), id(3, 10, 1), id(2, 1, 1), id(0, 7, 1)],
  [...[4, 5, 6, 7].map((n) => id(1, n, 1)), ...[1, 2, 3].map((n) => id(0, n, 1)), ...[11, 12, 13].map((n) => id(3, n)), id(0, 6), id(2, 13, 1), id(1, 9), id(3, 8, 1)],
  [id(1, 8, 1), id(1, 9, 1), id(1, 10, 1), id(1, 11, 1), id(1, 12), ...[4, 5, 6].map((n) => id(0, n, 1)), id(3, 4, 1), id(1, 4), id(2, 4, 1), ...[1, 2, 3].map((n) => id(2, n))],
];

describe("perişan: ceza hesabı", () => {
  it("çarpan ve gösterge ödülü okeyin rengine bağlı", () => {
    expect([0, 1, 2, 3].map((c) => multiplierFor(okeyFor(id(c, 5))))).toEqual([5, 5, 10, 10]);
    expect([0, 1, 2, 3].map((c) => showBonusFor(okeyFor(id(c, 5))))).toEqual([50, 50, 100, 100]);
    // 13'ün okeyi 1'dir.
    expect(multiplierFor(okeyFor(id(3, 13)))).toBe(10);
  });

  it("pere girmeyen taşlar toplanır; per ile çiftin hangisi az yazarsa o", () => {
    const okey = okeyFor(BLACK5);
    expect(penaltyOf([id(0, 1), id(0, 2), id(0, 3), id(3, 13), id(1, 7)], okey)).toMatchObject({ sum: 20 });
    expect(penaltyOf([id(0, 1), id(0, 2), id(0, 3), id(3, 13), id(1, 7)], okey).tiles).toHaveLength(2);
    // Çiftler: perde hiçbiri yok, çiftlere göre yalnız sarı 1 kalır.
    expect(penaltyOf([id(0, 5), id(0, 5, 1), id(1, 9), id(1, 9, 1), id(3, 13), id(3, 13, 1), id(0, 1)], okey).sum).toBe(1);
    expect(penaltyOf(MELDS, okey).sum).toBe(0);
    // 11, 12, başka renk 12 ve okey: seri (11-12-[13]) 12 bırakır, küt (12-12-[okey]) 11 bırakır: az olan.
    expect(penaltyOf([id(0, 11), id(0, 12), id(1, 12), okey], okey).sum).toBe(11);
  });

  it("elde kalan okey ve sahte okey okeyin sayısı kadar", () => {
    const okey = okeyFor(BLACK5);
    const wild = id(2, 6);
    expect(tileValue(wild, okey)).toBe(6);
    expect(tileValue(FAKE, okey)).toBe(6);
    expect(penaltyOf([wild], okey).sum).toBe(6);
    // Okey tek taşı tamamlayıp çift yapar: ceza yok.
    expect(penaltyOf([wild, id(3, 13)], okey).sum).toBe(0);
  });
});

describe("perişan motoru", () => {
  it("dağıtım: 15/14 taş, taşlar eksiksiz, puanlar sıfırdan", () => {
    const state = perisanGame.create(RULES, 4, 7);
    checkTiles(state);
    expect(state.scores).toEqual([0, 0, 0, 0]);
    expect(state.hands.map((h) => h.length).sort()).toEqual([14, 14, 14, 15]);
    expect(perisanGame.viewFor(state, 0).multiplier).toBe(multiplierFor(okeyFor(state.indicator)));
  });

  it("sırası olmayan ya da yanlış adımdaki hamle reddedilir", () => {
    const state = perisanGame.create(RULES, 4, 7);
    const other = (state.turn + 1) % 4;
    expect(() => perisanGame.apply(state, other, { type: "draw", from: "pile" })).toThrow(IllegalMove);
    expect(() => perisanGame.apply(state, state.turn, { type: "draw", from: "pile" })).toThrow(IllegalMove);
    expect(() => perisanGame.apply(state, state.turn, { type: "finish", tile: state.hands[state.turn]![0]! })).toThrow(IllegalMove);
  });

  it("biten −100, diğerlerine pere girmeyenlerin toplamı × 10 (siyah okey), eli bitmiş olana 1000", () => {
    const state = rigged([...MELDS, id(1, 13)], { others: OTHERS });
    expect(perisanFinishingTiles(perisanGame.viewFor(state, 0))).toEqual([id(1, 13)]);
    const done = perisanGame.apply(state, 0, { type: "finish", tile: id(1, 13) });
    checkTiles(done);
    const okey = okeyFor(BLACK5);
    const sums = OTHERS.map((h) => penaltyOf(h, okey).sum);
    expect(sums).toEqual([43, 36, 0]);
    expect(done.phase).toBe("roundOver");
    expect(done.scores).toEqual([-100, 430, 360, 1000]);
    expect(done.result!.deltas).toEqual([-100, 430, 360, 1000]);
    expect(done.result!.notes).toEqual([
      { code: "finished", seat: 0, n: 100 },
      { code: "penalty", seat: 1, n: 430 },
      { code: "penalty", seat: 2, n: 360 },
      { code: "ready", seat: 3, n: 1000 },
    ]);
    // El bitince cezalı taşlar ve bütün eller herkese açılır; oyun sürerken açılmaz.
    const after = perisanGame.viewFor(done, 3);
    expect(after.penalties![1]!.sum).toBe(43);
    expect(after.penalties![3]).toMatchObject({ sum: 0, ready: true });
    expect(after.hands![1]).toEqual(OTHERS[0]);
    expect(after.hands![0]).toHaveLength(14);
    expect(perisanGame.viewFor(state, 3).penalties).toBeNull();
    expect(perisanGame.viewFor(state, 3).hands).toBeNull();
  });

  it("mavi okeyde çarpan 5", () => {
    const others = OTHERS.map((h) => h.map((t) => (t === id(1, 6, 1) ? id(2, 6, 1) : t)));
    const state = rigged([...MELDS, id(1, 13)], { indicator: BLUE5, others });
    const done = perisanGame.apply(state, 0, { type: "finish", tile: id(1, 13) });
    const okey = okeyFor(BLUE5);
    expect(done.scores).toEqual([-100, ...others.slice(0, 2).map((h) => penaltyOf(h, okey).sum * 5), 1000]);
  });

  it("okey atarak ya da çiftle bitiş: biten −200, rakip cezaları 2 kat (ikisi birden de 2 kat)", () => {
    const wild = id(2, 6);
    const okey = okeyFor(BLACK5);
    const sums = [...OTHERS.slice(0, 2).map((h) => penaltyOf(h, okey).sum * 10), 1000];
    const byOkey = perisanGame.apply(rigged([...MELDS, wild], { others: OTHERS }), 0, { type: "finish", tile: wild });
    expect(byOkey.scores).toEqual([-200, ...sums.map((n) => n * 2)]);
    expect(byOkey.result!.notes.map((n) => n.code)).toContain("okeyDiscard");

    const extra = id(1, 13);
    const byPairs = perisanGame.apply(rigged([...PAIRS, extra], { others: OTHERS }), 0, { type: "finish", tile: extra });
    expect(byPairs.scores).toEqual([-200, ...sums.map((n) => n * 2)]);
    const both = perisanGame.apply(rigged([...PAIRS, wild], { others: OTHERS }), 0, { type: "finish", tile: wild });
    expect(both.scores).toEqual([-200, ...sums.map((n) => n * 2)]);
  });

  it("çifte giden bitmeyenin cezası iki katı; okey ya da çiftle bitişte dört katı", () => {
    const okey = okeyFor(BLACK5);
    // Beş çift (mavi 1, 3, 5; kırmızı 5, 7) ve dört tek taş; hiç per yok: çiftlerle 37, perlerle 79 kalır.
    const goingPairs = [...[[1, 1], [1, 3], [1, 5], [3, 5], [3, 7]].flatMap(([c, n]) => [id(c!, n!), id(c!, n!, 1)]), id(0, 11), id(3, 10), id(1, 9), id(0, 7)];
    expect(penaltyOf(goingPairs, okey)).toMatchObject({ sum: 37, pairs: true });
    // Perle diziliş eşit ya da daha azsa çifte gitmiyor sayılır.
    expect(penaltyOf(OTHERS[0]!, okey).pairs).toBeUndefined();
    const plain = perisanGame.apply(rigged([...MELDS, id(1, 13)], { others: [goingPairs] }), 0, { type: "finish", tile: id(1, 13) });
    expect(plain.scores[1]).toBe(37 * 10 * 2);
    expect(plain.result!.notes).toContainEqual({ code: "penaltyPairs", seat: 1, n: 740 });
    expect(perisanGame.viewFor(plain, 2).penalties![1]).toMatchObject({ sum: 37, pairs: true });
    const wild = id(2, 6);
    const byOkey = perisanGame.apply(rigged([...MELDS, wild], { others: [goingPairs] }), 0, { type: "finish", tile: wild });
    expect(byOkey.scores[1]).toBe(37 * 10 * 4);
    // Yedi çifti tamam ama açamamış: 1000 × 2.
    const sevenPairs = [[1, 1], [1, 3], [1, 5], [3, 5], [3, 7], [3, 9], [2, 13]].flatMap(([c, n]) => [id(c!, n!), id(c!, n!, 1)]);
    const readyPairs = perisanGame.apply(rigged([...MELDS, id(1, 13)], { others: [sevenPairs] }), 0, { type: "finish", tile: id(1, 13) });
    [plain, byOkey, readyPairs].forEach(checkTiles);
    expect(readyPairs.scores[1]).toBe(2000);
    expect(readyPairs.result!.notes).toContainEqual({ code: "readyPairs", seat: 1, n: 2000 });
  });

  it("gösterge: kendi sırasında her an, elde bir kez; siyahta −100, mavide −50", () => {
    const twin = id(2, 5, 1);
    const hand = [twin, ...MELDS];
    let state = rigged(hand);
    expect(perisanGame.viewFor(state, 0).canShow).toBe(true);
    expect(perisanGame.viewFor(state, 1).canShow).toBe(false);
    // İlk turu geçti: taş attı, sıra yeniden geldi.
    state = perisanGame.apply(state, 0, { type: "discard", tile: MELDS[0]! });
    state.turn = 0;
    state.step = "draw";
    expect(perisanGame.viewFor(state, 0).canShow).toBe(true);
    const shown = perisanGame.apply(state, 0, { type: "show" });
    expect(shown.scores).toEqual([-100, 0, 0, 0]);
    expect(shown).toMatchObject({ turn: 0, step: "draw", shown: 0 });
    expect(() => perisanGame.apply(shown, 0, { type: "show" })).toThrow(IllegalMove);
    expect(() => perisanGame.apply(state, 1, { type: "show" })).toThrow(IllegalMove);
    expect(perisanGame.apply(rigged([id(1, 5, 1), ...MELDS], { indicator: BLUE5 }), 0, { type: "show" }).scores).toEqual([-50, 0, 0, 0]);
  });

  it("gösterge ödülü el özetinde görünür, toplam bir kez yazılır", () => {
    const twin = id(2, 5, 1);
    const extra = id(1, 13);
    let state = rigged([...MELDS, extra], { others: [[twin, ...OTHERS[0]!.slice(1)], OTHERS[1]!, OTHERS[2]!] });
    state.turn = 1;
    state.step = "draw";
    state = perisanGame.apply(state, 1, { type: "show" });
    state.turn = 0;
    state.step = "discard";
    const done = perisanGame.apply(state, 0, { type: "finish", tile: extra });
    const penalty1 = penaltyOf(done.hands[1]!, okeyFor(BLACK5)).sum * 10;
    expect(done.result!.deltas[1]).toBe(penalty1 - 100);
    expect(done.scores[1]).toBe(penalty1 - 100);
    expect(done.result!.notes).toContainEqual({ code: "indicator", seat: 1, n: 100 });
  });

  it("eşli: bitenin eşine ceza yazılmaz; en az takım toplamı kazanır", () => {
    const state = rigged([...MELDS, id(1, 13)], { rules: { ...PARTNERS, rounds: 1 }, others: OTHERS });
    const done = perisanGame.apply(state, 0, { type: "finish", tile: id(1, 13) });
    expect(done.scores).toEqual([-100, 430, 0, 1000]);
    expect(done.phase).toBe("over");
    expect(done.winners).toEqual([0, 2]);
    expect(perisanGame.partnered!(PARTNERS, 4)).toBe(true);
    expect(perisanGame.partnered!(RULES, 4)).toBe(false);
  });

  it("tekli: herkes kendi; en az puanı olan kazanır", () => {
    const state = rigged([...MELDS, id(1, 13)], { rules: { ...RULES, rounds: 1 }, others: OTHERS });
    state.scores = [0, -300, 0, 0];
    const done = perisanGame.apply(state, 0, { type: "finish", tile: id(1, 13) });
    expect(done.scores).toEqual([-100, 130, 360, 1000]);
    expect(done.winners).toEqual([0]);
  });

  it("ortadaki taş biter, kimse açamazsa el pat: ceza yok, gösterge ödülü geri alınır, el tekrar oynanır", () => {
    const twin = id(2, 5, 1);
    let state = rigged([twin, ...MELDS.slice(1), id(1, 13)], { rules: { ...RULES, rounds: 1 }, others: OTHERS });
    state.scores = [50, 0, 0, 0];
    state = perisanGame.apply(state, 0, { type: "show" });
    expect(state.scores[0]).toBe(-50);
    state.pile = [];
    const done = perisanGame.apply(state, 0, { type: "discard", tile: id(1, 13) });
    expect(done.phase).toBe("roundOver");
    expect(done.result).toEqual({ deltas: [0, 0, 0, 0], winner: null, notes: [{ code: "pileEmpty" }] });
    expect(done.scores).toEqual([50, 0, 0, 0]);
    expect(perisanGame.viewFor(done, 1).hands).toHaveLength(4);
    const next = perisanGame.next(done);
    expect(next).toMatchObject({ phase: "play", round: 1, pats: 1, starter: 0, shown: null });
    expect(perisanGame.viewFor(next, 0).handNo).toBe(0);
  });

  it("el sayısı: seçilen sayıda el oynanır (1, 3, 13)", () => {
    for (const rounds of [1, 3, 13]) {
      let ended = 0;
      const { view } = playOut(perisanGame, {
        rules: { ...RULES, rounds },
        players: 4,
        seed: rounds,
        levels: ["medium"],
        check: (s: PerisanState) => {
          if (s.phase !== "play" && s.result?.winner !== null) ended = Math.max(ended, s.round - s.pats + 1);
        },
      });
      expect(view.phase).toBe("over");
      expect(ended).toBe(rounds);
    }
  });

  it("kurallar ağdan: serbest el sayısı kabul, aralık dışı ret", () => {
    expect(parseRules(PERISAN_FIELDS, { mode: "partners", rounds: 17 })).toEqual({ mode: "partners", rounds: 17 });
    expect(parseRules(PERISAN_FIELDS, { mode: "partners", rounds: 0 })).toBeNull();
    expect(parseRules(PERISAN_FIELDS, { mode: "takım", rounds: 11 })).toBeNull();
  });
});

describe("perişan: ortak sınamalar", () => {
  it("botlarla tekli ve eşli, her seviyede oyun biter", () => {
    for (const rules of [RULES, PARTNERS]) {
      for (const level of LEVELS) {
        for (let seed = 1; seed <= 3; seed++) {
          const { view } = playOut(perisanGame, { rules: { ...rules, rounds: 2 }, players: 4, seed, levels: [level], check: checkTiles });
          expect(view.phase).toBe("over");
          expect(view.winners?.length).toBeGreaterThan(0);
        }
      }
    }
  }, 60_000);

  it("görüş başkasının elini ve desteyi taşımaz", () => {
    for (const seed of [3, 8]) {
      let state = perisanGame.create(RULES, 4, seed);
      for (let i = 0; i < 9; i++) state = perisanGame.apply(state, state.turn, perisanGame.decide(perisanGame.viewFor(state, state.turn), "medium", () => 0.5));
      expectNoLeak(perisanGame, state, (copy: PerisanState, seat) => {
        copy.rng = 1;
        const hidden = [...copy.pile, ...copy.hands.flatMap((h, i) => (i === seat ? [] : h))].reverse();
        copy.hands = copy.hands.map((h, i) => (i === seat ? h : hidden.splice(0, h.length)));
        copy.pile = hidden;
      });
    }
  });

  it("bozuk hamle okunmaz", () => {
    expect(perisanGame.parseMove({ type: "draw", from: "left" })).toEqual({ type: "draw", from: "left" });
    expect(perisanGame.parseMove({ type: "finish", tile: 3 })).toEqual({ type: "finish", tile: 3 });
    expect(perisanGame.parseMove({ type: "show", x: 1 })).toEqual({ type: "show" });
    expect(perisanGame.parseMove({ type: "discard", tile: 106 })).toBeNull();
    expect(perisanGame.parseMove({ type: "nope" })).toBeNull();
    expect(perisanGame.parseMove(null)).toBeNull();
  });
});
