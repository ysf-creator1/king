/** Durum makinesi, erken bitiş, puanlama, King yapma, yeniden dağıtım, naturel düzen. */
import { describe, expect, it } from "vitest";
import {
  CLASSIC_RULES,
  EngineError,
  apply,
  canRequestRedeal,
  createGame,
  legalCards,
  legalContracts,
  sortCards,
  type Action,
  type GameState,
  type Seat,
} from "../src/index.js";
import { createRandom } from "../src/rng.js";
import { ids, play, playMany, playOutHand, rigged, rulesWith, simulateGame, sum } from "./helpers.js";

const code = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    if (e instanceof EngineError) return e.code;
    throw e;
  }
  return "OK";
};

function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object") {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

describe("yeni oyun", () => {
  it("13'er kart dağıtır, 52 farklı kart", () => {
    const { state } = createGame(CLASSIC_RULES, { seed: 42 });
    expect(state.hands.map((h) => h.length)).toEqual([13, 13, 13, 13]);
    expect(new Set(state.hands.flat()).size).toBe(52);
    expect(state.totalHands).toBe(20);
    expect(state.phase).toBe("select");
  });

  it("aynı tohum aynı dağıtım, farklı tohum farklı", () => {
    const a = createGame(CLASSIC_RULES, { seed: 7 }).state;
    expect(createGame(CLASSIC_RULES, { seed: 7 }).state).toEqual(a);
    expect(createGame(CLASSIC_RULES, { seed: 8 }).state.hands).not.toEqual(a.hands);
  });

  it("firstSelector twoOfDiamonds: ♦2'yi tutan seçer", () => {
    for (let seed = 0; seed < 20; seed++) {
      const { state } = createGame(CLASSIC_RULES, { seed });
      expect(state.hands[state.selector]).toContain("D2");
      expect(state.turn).toBe(state.selector);
    }
  });

  it("firstSelector random: tohuma bağlı, dört koltuk da çıkabiliyor", () => {
    const rules = rulesWith({ firstSelector: "random" });
    const seen = new Set<number>();
    for (let seed = 0; seed < 40; seed++) {
      const s = createGame(rules, { seed }).state;
      expect(createGame(rules, { seed }).state.selector).toBe(s.selector);
      seen.add(s.selector);
    }
    expect(seen.size).toBe(4);
  });

  it("firstSelector manual: verilen koltuk; verilmezse hata", () => {
    const rules = rulesWith({ firstSelector: "manual" });
    expect(createGame(rules, { seed: 1, firstSelector: 2 }).state.selector).toBe(2);
    expect(code(() => createGame(rules, { seed: 1 }))).toBe("MISSING_FIRST_SELECTOR");
  });

  it("geçersiz kurallarla oyun kurulmaz", () => {
    expect(code(() => createGame(rulesWith({ maxPerPenalty: 0 }), { seed: 1 }))).toBe("INVALID_RULES");
  });

  it("olaylarda kart dağılımı yok", () => {
    const { events } = createGame(CLASSIC_RULES, { seed: 3 });
    expect(events).toEqual([{ type: "handDealt", handIndex: 0, selector: expect.any(Number) }]);
  });
});

describe("eylem denetimi", () => {
  const start = () => createGame(rulesWith({ firstSelector: "manual" }), { seed: 5, firstSelector: 0 }).state;

  it("sıra başkasındayken seçim / kart yok", () => {
    const s = start();
    expect(code(() => apply(s, { type: "selectContract", seat: 1, contract: "kupa" }))).toBe("NOT_YOUR_TURN");
    expect(code(() => apply(s, { type: "playCard", seat: 0, card: s.hands[0][0]! }))).toBe("WRONG_PHASE");
    expect(code(() => apply(s, { type: "nextHand" }))).toBe("WRONG_PHASE");
  });

  it("yasak kontrat ve koz rengi denetlenir", () => {
    const s = start();
    expect(code(() => apply(s, { type: "selectContract", seat: 0, contract: "koz", trump: "S" }))).toBe("ILLEGAL_CONTRACT");
    const s2 = createGame(rulesWith({ firstSelector: "manual", firstHandsPenaltyOnly: 0 }), { seed: 5, firstSelector: 0 }).state;
    expect(code(() => apply(s2, { type: "selectContract", seat: 0, contract: "koz" }))).toBe("ILLEGAL_CONTRACT");
    expect(code(() => apply(s2, { type: "selectContract", seat: 0, contract: "kupa", trump: "H" }))).toBe("ILLEGAL_CONTRACT");
    expect(code(() => apply(s2, { type: "selectContract", seat: 0, contract: "koz", trump: "S" }))).toBe("OK");
  });

  it("yasak kart ve sıra denetlenir", () => {
    const s = rigged({ hands: ["S2 S3", "S4 H2", "", ""], contract: "elAlmaz" });
    expect(code(() => apply(s, { type: "playCard", seat: 1, card: "S4" }))).toBe("NOT_YOUR_TURN");
    expect(code(() => apply(s, { type: "playCard", seat: 0, card: "S4" }))).toBe("ILLEGAL_CARD");
    const s2 = play(s, "S2");
    expect(code(() => apply(s2, { type: "playCard", seat: 1, card: "H2" }))).toBe("ILLEGAL_CARD");
    expect(code(() => apply(s2, { type: "bogus" } as unknown as Action))).toBe("BAD_ACTION");
    expect(code(() => apply(s2, { type: "requestRedeal", seat: 7 } as unknown as Action))).toBe("BAD_ACTION");
  });

  it("apply durumu değiştirmez (saf)", () => {
    const s = deepFreeze(rigged({ hands: ["S2", "S4", "S5", "S6"], contract: "elAlmaz" }));
    const copy = structuredClone(s);
    const next = play(s, "S2");
    expect(s).toEqual(copy);
    expect(next).not.toBe(s);
  });

  it("aynı tohum ve eylemler aynı partiyi verir; JSON'a kaydedilen durumdan devam edilir", () => {
    const rules = rulesWith({ firstSelector: "manual" });
    const steps: [GameState, Action][] = [];
    const final = simulateGame(rules, 11, createRandom(1), { onAction: (st, ac) => steps.push([st, ac]) });
    expect(simulateGame(rules, 11, createRandom(1))).toEqual(final);
    for (const k of [0, 137, 500, steps.length - 1]) {
      let s = JSON.parse(JSON.stringify(steps[k]![0])) as GameState;
      for (const [, action] of steps.slice(k)) s = apply(s, action).state;
      expect(s).toEqual(final);
    }
  });
});

describe("oyun yönü (direction)", () => {
  it("ccw: sıra 0 → 1 → 2 → 3; sonraki seçen 1", () => {
    let s = rigged({ hands: ["S2", "S3", "S4", "S5"], contract: "elAlmaz", rules: { direction: "ccw" } });
    expect(s.turn).toBe(0);
    s = play(s, "S2");
    expect(s.turn).toBe(1);
    s = playOutHand(s);
    s = apply(s, { type: "nextHand" }).state;
    expect(s.selector).toBe(1);
  });

  it("cw: sıra 0 → 3 → 2 → 1; sonraki seçen 3", () => {
    let s = rigged({ hands: ["S2", "S3", "S4", "S5"], contract: "elAlmaz", rules: { direction: "cw" } });
    s = play(s, "S2");
    expect(s.turn).toBe(3);
    s = play(s, "S5");
    expect(s.turn).toBe(2);
    s = playOutHand(s);
    s = apply(s, { type: "nextHand" }).state;
    expect(s.selector).toBe(3);
  });

  it("seçen ilk kartı açar; eli alan sonraki eli açar", () => {
    let s = rigged({ hands: ["S2", "S14", "S4", "S5"], contract: "elAlmaz", selector: 0 });
    s = playMany(s, "S2 S14 S4 S5");
    expect(s.tricks[0]!.winner).toBe(1);
    expect(s.turn).toBe(1);
    expect(s.currentTrick).toEqual({ leader: 1, plays: [] });
  });
});

describe("kırılma durumları", () => {
  it("bir ele koz atılınca koz kırılır, sonra kozla açılabilir", () => {
    // 1. koltukta maça yok: maça açılınca koz (♥) atmak zorunda.
    let s = rigged({
      hands: ["S2 S3 H2", "H5 H6 D2 D3 D4 D5 D6 D7 D8 D9 D10 D11 D12", "S4 S5", "S6 S7"],
      contract: "koz",
      trump: "H",
    });
    expect(legalCards(s, 0)).not.toContain("H2");
    s = play(s, "S2");
    expect(legalCards(s, 1)).toEqual(["H5", "H6"]);
    s = playMany(s, "H5 S4 S6");
    expect(s.trumpBroken).toBe(true);
    expect(s.turn).toBe(1);
    expect(legalCards(s, 1)).toContain("H6");
  });

  it("bir ele kupa atılınca kupa kırılır (Kupa Almaz)", () => {
    let s = rigged({ hands: ["S2 H3", "H9 D2 D3 D4 D5 D6 D7 D8 D9 D10 D11 D12 D13", "S4", "S5"], contract: "kupa" });
    expect(legalCards(s, 0)).not.toContain("H3");
    s = playMany(s, "S2 H9");
    expect(s.heartsBroken).toBe(true);
  });
});

describe("erken bitiş (endWhenPenaltiesGone)", () => {
  // 0. koltuk ♠A ile açar, 1. koltukta maça yok ve K♥ var: K♥ ilk elde gider.
  const rifkiHands: [string, string, string, string] = [
    "S14 S13 S12 S11 S10 S9 S8 S7 S6 S5 S4 S3 S2",
    "H13 H14 H12 H11 H10 H9 H8 H7 H6 H5 H4 H3 H2",
    "",
    "",
  ];

  it("açık: Rıfkı K♥ alınınca biter, puan alana yazılır", () => {
    let s = rigged({ hands: rifkiHands, contract: "rifki" });
    expect(legalCards(s, 0)).toEqual(ids("S2 S3 S4 S5 S6 S7 S8 S9 S10 S11 S12 S13 S14"));
    s = play(s, "S14");
    expect(legalCards(s, 1)).toEqual(["H13"]);
    s = play(s, "H13");
    s = play(s, legalCards(s, 2)[0]!);
    const r = apply(s, { type: "playCard", seat: 3, card: legalCards(s, 3)[0]! });
    expect(r.state.phase).toBe("handComplete");
    expect(r.state.tricks).toHaveLength(1);
    expect(r.state.history[0]).toMatchObject({ contract: "rifki", scores: [-320, 0, 0, 0], tricksPlayed: 1 });
    expect(r.events).toContainEqual(expect.objectContaining({ type: "handScored", early: true }));
  });

  it("kapalı: Rıfkı 13 el oynanır, puan aynı", () => {
    let s = rigged({ hands: rifkiHands, contract: "rifki", rules: { endWhenPenaltiesGone: false } });
    s = playOutHand(s);
    expect(s.tricks).toHaveLength(13);
    expect(s.history[0]!.scores).toEqual([-320, 0, 0, 0]);
  });

  it("Kız Almaz 4 kız alınınca biter; toplam −400", () => {
    // 0. koltukta bütün maçalar; diğerleri maça açılınca kızlarını atmak zorunda.
    let s = rigged({ hands: ["S2 S3 S4 S5 S6 S7 S8 S9 S10 S11 S12 S13 S14", "H12", "D12", "C12"], contract: "kiz" });
    s = playMany(s, "S14");
    expect(legalCards(s, 1)).toEqual(["H12"]);
    s = playMany(s, "H12 D12 C12");
    expect(s.phase).toBe("play");
    s = play(s, "S12");
    s = playOutHand(s);
    expect(s.history[0]).toMatchObject({ tricksPlayed: 2, scores: [-400, 0, 0, 0] });
  });

  it.each(["elAlmaz", "sonIki"] as const)("%s her zaman 13 el oynanır", (contract) => {
    const s = playOutHand(rigged({ hands: ["", "", "", ""], contract }));
    expect(s.tricks).toHaveLength(13);
  });
});

describe("puanlama", () => {
  it.each([
    ["elAlmaz", -650],
    ["kupa", -390],
    ["erkek", -480],
    ["kiz", -400],
    ["sonIki", -360],
    ["rifki", -320],
  ] as const)("%s toplamı %i", (contract, total) => {
    const s = playOutHand(rigged({ hands: ["", "", "", ""], contract }));
    expect(sum(s.history[0]!.scores)).toBe(total);
    expect(s.totals).toEqual(s.history[0]!.scores);
  });

  it("koz toplamı +650, alınan el başına +50", () => {
    const s = playOutHand(rigged({ hands: ["", "", "", ""], contract: "koz", trump: "C" }));
    expect(sum(s.history[0]!.scores)).toBe(650);
    s.history[0]!.scores.forEach((sc) => expect(sc % 50).toBe(0));
  });

  it("puan ayarları (scores) uygulanır", () => {
    const rules = { scores: { ...CLASSIC_RULES.scores, elAlmaz: -10 } };
    const s = playOutHand(rigged({ hands: ["", "", "", ""], contract: "elAlmaz", rules }));
    expect(sum(s.history[0]!.scores)).toBe(-130);
  });

  it("Son İki: son iki eli alanlar −180'er", () => {
    const s = playOutHand(rigged({ hands: ["", "", "", ""], contract: "sonIki" }));
    const w11 = s.tricks[11]!.winner;
    const w12 = s.tricks[12]!.winner;
    const expected = [0, 0, 0, 0];
    expected[w11]! -= 180;
    expected[w12]! -= 180;
    expect(s.history[0]!.scores).toEqual(expected);
  });
});

describe("King yapma (kingEndsGame)", () => {
  const allTrumps: [string, string, string, string] = ["H2 H3 H4 H5 H6 H7 H8 H9 H10 H11 H12 H13 H14", "", "", ""];

  it("kapalı: 13 el alsa da oyun sürer", () => {
    const s = playOutHand(rigged({ hands: allTrumps, contract: "koz", trump: "H" }));
    expect(s.tricks.every((t) => t.winner === 0)).toBe(true);
    expect(s.phase).toBe("handComplete");
    expect(s.kingBy).toBeNull();
  });

  it.each([10, 11, 13] as const)("%i: sayıya ulaşan oyuncu partiyi kazanır", (k) => {
    let s = rigged({ hands: allTrumps, contract: "koz", trump: "H", rules: { kingEndsGame: k } });
    const events = [];
    while (s.phase === "play") {
      const r = apply(s, { type: "playCard", seat: s.turn!, card: legalCards(s, s.turn!)[0]! });
      events.push(...r.events);
      s = r.state;
      if (s.tricks.length === k - 1) expect(s.kingBy).toBeNull();
      if (s.tricks.length === k) expect(s.kingBy).toBe(0);
    }
    expect(s.tricks).toHaveLength(13);
    expect(s.phase).toBe("gameOver");
    expect(events.at(-1)).toEqual({ type: "gameOver", totals: [650, 0, 0, 0], winners: [0], kingBy: 0 });
  });

  it("ceza elinde King yapılmaz", () => {
    const s = playOutHand(rigged({ hands: allTrumps, contract: "elAlmaz", rules: { kingEndsGame: 10 } }));
    expect(s.kingBy).toBeNull();
    expect(s.phase).toBe("handComplete");
  });
});

describe("yeniden dağıtım (misdealIfWeakTrumpHand)", () => {
  // 2. koltukta 10'dan büyük kart yok.
  const weak: [string, string, string, string] = ["", "", "S2 S3 S4 S5 S6 S7 S8 S9 S10 H2 H3 H4 H5", ""];

  it("açık: zayıf el koz elinde, ilk karttan önce yeniden dağıtım ister", () => {
    const s = rigged({ hands: weak, contract: "koz", trump: "D", selector: 1 });
    expect(canRequestRedeal(s, 2)).toBe(true);
    expect(canRequestRedeal(s, 0)).toBe(false);
    const r = apply(s, { type: "requestRedeal", seat: 2 });
    expect(r.events[0]).toEqual({ type: "redealRequested", seat: 2 });
    expect(r.state.phase).toBe("select");
    expect(r.state.selector).toBe(1);
    expect(r.state.handIndex).toBe(0);
    expect(r.state.hands).not.toEqual(s.hands);
    expect(new Set(r.state.hands.flat()).size).toBe(52);
    expect(legalContracts(r.state, 1)).toContain("koz");
  });

  it("ilk karttan sonra istenemez", () => {
    const s0 = rigged({ hands: weak, contract: "koz", trump: "D", selector: 1 });
    const s = play(s0, legalCards(s0, 1)[0]!);
    expect(code(() => apply(s, { type: "requestRedeal", seat: 2 }))).toBe("REDEAL_NOT_ALLOWED");
  });

  it("ceza elinde istenemez", () => {
    const s = rigged({ hands: weak, contract: "kupa", selector: 1 });
    expect(canRequestRedeal(s, 2)).toBe(false);
  });

  it("kapalı: istenemez", () => {
    const s = rigged({ hands: weak, contract: "koz", trump: "D", selector: 1, rules: { misdealIfWeakTrumpHand: false } });
    expect(canRequestRedeal(s, 2)).toBe(false);
    expect(code(() => apply(s, { type: "requestRedeal", seat: 2 }))).toBe("REDEAL_NOT_ALLOWED");
  });
});

describe("naturel düzen (selectionMode)", () => {
  const rules = rulesWith({ selectionMode: "naturel", firstSelector: "manual" });

  it("ceza elleri sırayla ve kendiliğinden başlar", () => {
    const r = createGame(rules, { seed: 1, firstSelector: 0 });
    expect(r.state.phase).toBe("play");
    expect(r.state.contract).toBe("elAlmaz");
    expect(r.events).toContainEqual({ type: "contractSelected", seat: 0, contract: "elAlmaz", trump: null });
    let s = playOutHand(r.state);
    s = apply(s, { type: "nextHand" }).state;
    expect(s.contract).toBe("kupa");
    expect(s.selector).toBe(1);
  });

  it("koz elinde seçen yalnız rengi seçer", () => {
    let s = createGame(rulesWith({ selectionMode: "naturel", naturelOrder: ["koz", "rifki"], firstSelector: "manual" }), {
      seed: 1,
      firstSelector: 2,
    }).state;
    expect(s.phase).toBe("select");
    expect(legalContracts(s, 2)).toEqual(["koz"]);
    expect(code(() => apply(s, { type: "selectContract", seat: 2, contract: "kupa" }))).toBe("ILLEGAL_CONTRACT");
    s = apply(s, { type: "selectContract", seat: 2, contract: "koz", trump: "C" }).state;
    expect(s.trump).toBe("C");
    s = apply(playOutHand(s), { type: "nextHand" }).state;
    expect(s.contract).toBe("rifki");
    s = playOutHand(s);
    expect(s.phase).toBe("gameOver");
    expect(s.history).toHaveLength(2);
  });

  it("secmeli (varsayılan): ilk elde seçim beklenir", () => {
    expect(createGame(CLASSIC_RULES, { seed: 1 }).state.phase).toBe("select");
  });
});

describe("tam parti", () => {
  it("20 el, herkes 3 ceza + 2 koz seçer, her ceza 2 kez, toplam 0", () => {
    const s = simulateGame(CLASSIC_RULES, 99, createRandom(99));
    expect(s.phase).toBe("gameOver");
    expect(s.history).toHaveLength(20);
    for (const seat of [0, 1, 2, 3] as Seat[]) {
      const mine = s.history.filter((h) => h.selector === seat);
      expect(mine.filter((h) => h.contract === "koz")).toHaveLength(2);
      expect(mine.filter((h) => h.contract !== "koz")).toHaveLength(3);
    }
    expect(s.history[0]!.contract).not.toBe("koz");
    expect(sum(s.totals)).toBe(0);
  });

  it("eller kendi içinde sıralı tutulur", () => {
    const { state } = createGame(CLASSIC_RULES, { seed: 4 });
    for (const h of state.hands) expect(h).toEqual(sortCards(h));
  });
});
