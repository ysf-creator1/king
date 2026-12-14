import {
  CLASSIC_RULES,
  CONTRACT_KINDS,
  PENALTY_KINDS,
  SEATS,
  apply,
  createGame,
  createRandom,
  expectedTotal,
  legalCards,
  legalContracts,
  shuffle,
  sortCards,
  viewFor,
  type CardId,
  type GameState,
  type PerSeat,
  type PlayerView,
  type Seat,
  type TableRules,
} from "@king/engine";
import { describe, expect, it } from "vitest";
import {
  AVAILABLE_DIFFICULTIES,
  DIFFICULTIES,
  createExpertPolicy,
  easyPolicy,
  expertPolicy,
  hardPolicy,
  mediumPolicy,
  policyFor,
  type CardPolicy,
} from "../src/index.js";
import { duplicateEdge, nextAction, playGame, type Policies } from "./harness.js";

/** Testlerde hızlı ve deterministik Ekstra zor (süre sınırı yok). */
const quickExpert = createExpertPolicy({ samples: 12, selectionSamples: 6, timeBudgetMs: 0 });
const all = (p: CardPolicy): Policies => [p, p, p, p];
const NATUREL: TableRules = { ...CLASSIC_RULES, selectionMode: "naturel" };

describe("seviyeler", () => {
  it("bütün seviyeler hazır ve policyFor her birini döner", () => {
    expect(AVAILABLE_DIFFICULTIES).toEqual(DIFFICULTIES);
    expect(policyFor("easy")).toBe(easyPolicy);
    expect(policyFor("medium")).toBe(mediumPolicy);
    expect(policyFor("hard")).toBe(hardPolicy);
    expect(policyFor("expert")).toBe(expertPolicy);
    for (const d of DIFFICULTIES) expect(policyFor(d).difficulty).toBe(d);
  });
});

describe("tam partiler: yasal hamleler, toplam tutar", () => {
  it.each([
    ["Orta, klasik", all(mediumPolicy), CLASSIC_RULES, 12],
    ["Zor, klasik", all(hardPolicy), CLASSIC_RULES, 12],
    ["Orta, naturel", all(mediumPolicy), NATUREL, 6],
    ["Zor, cw + gevşek kurallar", all(hardPolicy), { ...CLASSIC_RULES, direction: "cw", trumpMustRuff: false, noHeartLeadUntilBroken: false, endWhenPenaltiesGone: false }, 6],
    ["Zor, sıkı kurallar", all(hardPolicy), { ...CLASSIC_RULES, penaltyMustOvertake: true, overtakeScope: "anyTrump", kingEndsGame: 10 }, 6],
    ["karışık masa", [easyPolicy, mediumPolicy, hardPolicy, quickExpert] as Policies, CLASSIC_RULES, 1],
  ] as const)("%s", { timeout: 60_000 }, (_name, policies, rules, games) => {
    for (let seed = 1; seed <= games; seed++) {
      const end = playGame(rules, seed, policies);
      expect(end.phase).toBe("gameOver");
      expect(end.totals.reduce((a, b) => a + b, 0)).toBe(expectedTotal(rules, end.history));
    }
  });
});

/** Rakip elleri, her rakibin kart sayısı korunarak yeniden dağıtılmış kopya. */
function reshuffleOpponents(state: GameState, seat: Seat, seed: number): GameState {
  const others = SEATS.filter((s) => s !== seat);
  const [mixed] = shuffle(
    others.flatMap((s) => state.hands[s]),
    seed,
  );
  const hands = [...state.hands] as CardId[][];
  let at = 0;
  for (const s of others) {
    hands[s] = sortCards(mixed.slice(at, at + state.hands[s].length));
    at += state.hands[s].length;
  }
  return { ...state, hands: hands as unknown as PerSeat<readonly CardId[]> };
}

function midGame(seed: number, steps: number): GameState {
  const rng = createRandom(seed);
  let state = createGame(CLASSIC_RULES, { seed, firstSelector: 0 }).state;
  for (let i = 0; i < steps; i++) {
    const action = nextAction(state, all(mediumPolicy), rng);
    if (action === null || action.type === "nextHand") break;
    state = apply(state, action).state;
  }
  return state;
}

describe("gizli bilgi yok (docs/AI.md §1): rakip elleri farklıyken aynı görüş aynı kararı verir", () => {
  it.each([
    ["Orta", mediumPolicy],
    ["Zor", hardPolicy],
    ["Ekstra zor", quickExpert],
  ] as const)("%s", (_name, policy) => {
    let compared = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const state = midGame(seed, 3 + ((seed * 7) % 45));
      if (state.phase !== "play" && state.phase !== "select") continue;
      const seat = (state.phase === "play" ? state.turn : state.selector)!;
      const other = reshuffleOpponents(state, seat, seed * 7919);
      expect(other.hands).not.toEqual(state.hands);
      const a = viewFor(state, seat);
      const b = viewFor(other, seat);
      expect(b).toEqual(a);
      if (state.phase === "play") {
        expect(policy.chooseCard(b, legalCards(other, seat), createRandom(seed))).toBe(
          policy.chooseCard(a, legalCards(state, seat), createRandom(seed)),
        );
      } else {
        expect(policy.chooseContract(b, legalContracts(other, seat), createRandom(seed))).toEqual(
          policy.chooseContract(a, legalContracts(state, seat), createRandom(seed)),
        );
      }
      compared++;
    }
    expect(compared).toBeGreaterThan(30);
  });
});

describe("güç sıralaması (eşli karşılaştırma: aynı dağıtımlar, sınanan koltukta iki seviye)", () => {
  it("Orta, Kolay'dan el başına belirgin iyi", () => {
    expect(duplicateEdge(mediumPolicy, easyPolicy, easyPolicy, 140)).toBeGreaterThan(20);
  });

  it("Zor, ceza oyunlarında Orta'dan iyi", () => {
    expect(duplicateEdge(hardPolicy, mediumPolicy, mediumPolicy, 360, PENALTY_KINDS)).toBeGreaterThan(2);
  });

  it("Zor, kozda Orta'dan kötü değil", () => {
    expect(duplicateEdge(hardPolicy, mediumPolicy, mediumPolicy, 400, ["koz"])).toBeGreaterThan(-3);
  });

  it("Ekstra zor, Zor'dan iyi", () => {
    const expert = createExpertPolicy({ samples: 24, selectionSamples: 6, timeBudgetMs: 0 });
    expect(duplicateEdge(expert, hardPolicy, hardPolicy, 28, CONTRACT_KINDS)).toBeGreaterThan(5);
  }, 60_000);
});

describe("Ekstra zor: süre bütçesi", () => {
  it("varsayılan ayarlarla en ağır karar (13 kartla açış) 1 sn'yi geçmez", () => {
    let worst = 0;
    for (const contract of ["kupa", "koz", "elAlmaz"] as const) {
      const rules: TableRules = {
        ...CLASSIC_RULES,
        firstSelector: "manual",
        firstHandsPenaltyOnly: 0,
        misdealIfWeakTrumpHand: false,
        noTrumpLeadUntilBroken: false,
        noHeartLeadUntilBroken: false,
      };
      let state = createGame(rules, { seed: 9, firstSelector: 0 }).state;
      state = apply(state, { type: "selectContract", seat: 0, contract, trump: contract === "koz" ? "S" : null }).state;
      const started = performance.now();
      expertPolicy.chooseCard(viewFor(state, 0), legalCards(state, 0), createRandom(1));
      worst = Math.max(worst, performance.now() - started);
    }
    expect(worst).toBeLessThan(1000);
  }, 10_000);

  it("süre dolunca en az 8 örnekle karar verir (yavaş cihaz)", () => {
    let clock = 0;
    // Saat her okumada 1 sn ilerler: bütçe ilk denetimde dolar.
    const slow = createExpertPolicy({ samples: 500, selectionSamples: 500, timeBudgetMs: 100, now: () => (clock += 1000) });
    const eight = createExpertPolicy({ samples: 8, selectionSamples: 8, timeBudgetMs: 0 });
    let compared = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const state = midGame(seed, 4 + seed * 3);
      if (state.phase !== "play") continue;
      const seat = state.turn!;
      const legal = legalCards(state, seat);
      expect(slow.chooseCard(viewFor(state, seat), legal, createRandom(seed))).toBe(
        eight.chooseCard(viewFor(state, seat), legal, createRandom(seed)),
      );
      compared++;
    }
    expect(compared).toBeGreaterThan(5);
  });
});

function view(partial: Partial<PlayerView>): PlayerView {
  const base = viewFor(createGame(CLASSIC_RULES, { seed: 1, firstSelector: 0 }).state, 0);
  return { ...base, phase: "play", turn: 0, trickHistory: [], ...partial };
}

describe("Orta ve Zor: belgedeki sezgisel kurallar", () => {
  const levels = [
    ["Orta", mediumPolicy],
    ["Zor", hardPolicy],
  ] as const;

  it.each(levels)("%s: ceza oyununda güvenli altından girer (yerdekinin hemen altındaki en büyük kart)", (_n, p) => {
    const hand: CardId[] = ["S3", "S8", "S11", "S14", "D2", "D5", "C3", "C7", "C9", "H4", "H6", "H8", "D9"];
    const v = view({ contract: "elAlmaz", hand, currentTrick: { leader: 2, plays: [{ seat: 2, card: "S9" }, { seat: 3, card: "S12" }] } });
    expect(p.chooseCard(v, ["S3", "S8", "S11", "S14"], createRandom(1))).toBe("S11");
  });

  it.each(levels)("%s: rengi yoksa en tehlikeli kartı (ceza kartı) atar", (_n, p) => {
    const hand: CardId[] = ["D2", "D3", "D12", "C2", "C4", "C6", "C8", "C10", "H3", "H5", "H7", "H9", "H11"];
    const v = view({
      contract: "kiz",
      rules: { ...CLASSIC_RULES, mustDiscardPenaltyWhenVoid: false },
      hand,
      currentTrick: { leader: 1, plays: [{ seat: 1, card: "S5" }, { seat: 2, card: "S13" }, { seat: 3, card: "S2" }] },
    });
    expect(p.chooseCard(v, hand, createRandom(1))).toBe("D12");
  });

  it.each(levels)("%s: rengi yoksa ve ceza kartı yoksa en büyük kartını eritir", (_n, p) => {
    const hand: CardId[] = ["D2", "D3", "D14", "C2", "C4", "C6", "C8", "C10", "H3", "H5", "H7", "H9", "H11"];
    const v = view({ contract: "elAlmaz", hand, currentTrick: { leader: 1, plays: [{ seat: 1, card: "S5" }, { seat: 2, card: "S13" }, { seat: 3, card: "S2" }] } });
    expect(p.chooseCard(v, hand, createRandom(1))).toBe("D14");
  });

  it.each(levels)("%s: kozda son oyuncuysa eli alan en küçük kartla alır", (_n, p) => {
    const hand: CardId[] = ["S3", "S10", "S12", "S14", "D2", "D5", "C3", "C7", "C9", "H4", "H6", "H8", "D9"];
    const v = view({ contract: "koz", trump: "H", hand, currentTrick: { leader: 1, plays: [{ seat: 1, card: "S5" }, { seat: 2, card: "S9" }, { seat: 3, card: "S7" }] } });
    expect(p.chooseCard(v, ["S3", "S10", "S12", "S14"], createRandom(1))).toBe("S10");
  });

  it.each(levels)("%s: kozda eli alamıyorsa en küçük kartı atar", (_n, p) => {
    const hand: CardId[] = ["S3", "S6", "S8", "D14", "D5", "C3", "C7", "C9", "C14", "H4", "H6", "H8", "D9"];
    const v = view({ contract: "koz", trump: "H", hand, currentTrick: { leader: 1, plays: [{ seat: 1, card: "S5" }, { seat: 2, card: "S14" }, { seat: 3, card: "S7" }] } });
    expect(p.chooseCard(v, ["S3", "S6", "S8"], createRandom(1))).toBe("S3");
  });

  it.each(levels)("%s: uzun ve güçlü renkle koz seçer, o rengi koz yapar", (_n, p) => {
    const hand: CardId[] = ["S14", "S13", "S12", "S11", "S9", "S7", "S4", "H14", "H13", "D14", "D3", "C14", "C2"];
    const choice = p.chooseContract(view({ phase: "select", hand }), ["elAlmaz", "kupa", "rifki", "koz"], createRandom(1));
    expect(choice).toEqual({ contract: "koz", trump: "S" });
  });

  it.each(levels)("%s: korumasız kupa Papazıyla Rıfkı seçmez", (_n, p) => {
    const hand: CardId[] = ["H13", "S2", "S3", "S4", "S5", "D2", "D3", "D4", "D5", "C2", "C3", "C4", "C5"];
    const choice = p.chooseContract(view({ phase: "select", hand }), ["elAlmaz", "rifki", "sonIki"], createRandom(1));
    expect(choice.contract).not.toBe("rifki");
  });

  it.each(levels)("%s: hep küçük kartlı elde koz değil, en çok cezalı el almayı (El Almaz) seçer", (_n, p) => {
    const hand: CardId[] = ["S2", "S3", "S4", "S5", "H2", "H3", "H4", "D2", "D3", "D4", "C2", "C3", "C4"];
    const choice = p.chooseContract(view({ phase: "select", hand }), ["elAlmaz", "kupa", "kiz", "rifki", "koz"], createRandom(1));
    expect(choice.contract).toBe("elAlmaz");
  });

  it("Zor, başka seçimi kalmışken kolay cezayı harcamaz; Orta harcayabilir", () => {
    let differs = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const state = createGame({ ...CLASSIC_RULES, firstSelector: "manual" }, { seed, firstSelector: 0 }).state;
      const v = viewFor(state, 0);
      const legal = legalContracts(state, 0);
      const m = mediumPolicy.chooseContract(v, legal, createRandom(1)).contract;
      const h = hardPolicy.chooseContract(v, legal, createRandom(1)).contract;
      if (m !== h) {
        differs++;
        expect(["elAlmaz", "kupa"]).toContain(m);
      }
    }
    expect(differs).toBeGreaterThan(0);
  });

  it.each([mediumPolicy, hardPolicy, quickExpert])("zayıf koz elinde yeniden dağıtım ister", (p) => {
    expect(p.wantsRedeal(view({ canRequestRedeal: true }), createRandom(1))).toBe(true);
  });
});
