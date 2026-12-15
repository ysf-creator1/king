import {
  CLASSIC_RULES,
  apply,
  createGame,
  createRandom,
  legalCards,
  legalContracts,
  viewFor,
  type CardId,
  type CompletedTrick,
  type GameState,
  type PlayerView,
  type Seat,
} from "@king/engine";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_COACH_OPTIONS,
  adviseCard,
  adviseContract,
  hardPolicy,
  rate,
  type CardAdvice,
  type CoachOptions,
  type ReasonCode,
} from "../src/index.js";

const quick: CoachOptions = { ...DEFAULT_COACH_OPTIONS, samples: 60, selectionSamples: 12, timeBudgetMs: 0 };

function view(partial: Partial<PlayerView> & Pick<PlayerView, "contract" | "hand">): PlayerView {
  const base = viewFor(createGame(CLASSIC_RULES, { seed: 1, firstSelector: 0 }).state, 0);
  return {
    ...base,
    phase: "play",
    trump: null,
    turn: 0,
    currentTrick: { leader: 0, plays: [] },
    trickHistory: [],
    handCounts: [13, 13, 13, 13],
    ...partial,
  };
}

const codes = (advice: CardAdvice, card: CardId): ReasonCode[] => advice.options.find((o) => o.card === card)!.reasons.map((r) => r.code);

describe("koç: derece", () => {
  it("eşikler: ≤5 İyi, 5–30 Zayıf, >30 ya da ceza olasılığı >%40 Riskli; en iyi her zaman En iyi", () => {
    expect(rate(0, 0.9, true)).toBe("best");
    expect(rate(5, 0.9, false)).toBe("good");
    expect(rate(6, 0.1, false)).toBe("weak");
    expect(rate(30, 0.4, false)).toBe("weak");
    expect(rate(6, 0.41, false)).toBe("risky");
    expect(rate(31, 0, false)).toBe("risky");
    expect(rate(10, 0, false, { good: 10, weak: 20, riskyPenaltyChance: 0.5 })).toBe("good");
  });
});

describe("koç: Kupa Almaz senaryosu (tasarım 05)", () => {
  // 1. elde Ayşe (1) maça yerine ♥2 attı (maçası yok). Mert (2) aldı, ♠9 açtı; Zeynep (3) ♠Q attı.
  // Sıra bende (0), sonra Ayşe: ♠A ile eli alırsam Ayşe kupa atmak zorunda.
  const hand: CardId[] = ["S14", "S10", "S7", "S2", "H14", "H11", "H5", "C11", "C8", "D13", "D9", "D3"];
  const first: CompletedTrick = {
    leader: 0,
    winner: 2,
    plays: [{ seat: 0, card: "S3" }, { seat: 1, card: "H2" }, { seat: 2, card: "S8" }, { seat: 3, card: "S6" }],
  };
  const v = view({
    contract: "kupa",
    hand,
    handCounts: [12, 12, 11, 11],
    trickHistory: [first],
    heartsBroken: true,
    currentTrick: { leader: 2, plays: [{ seat: 2, card: "S9" }, { seat: 3, card: "S12" }] },
  });
  const legal: CardId[] = ["S14", "S10", "S7", "S2"];
  const advice = adviseCard(v, legal, createRandom(7), quick);

  it("her yasal kart için tek bir seçenek, tek bir En iyi", () => {
    expect(advice.options.map((o) => o.card).sort()).toEqual(["S10", "S14", "S2", "S7"]);
    expect(advice.options.filter((o) => o.rating === "best")).toHaveLength(1);
    expect(advice.options[0]!.card).toBe(advice.best);
  });

  it("eli alan ♠A riskli; en iyi kart eli almayan bir maça", () => {
    expect(["S10", "S7", "S2"]).toContain(advice.best);
    const ace = advice.options.find((o) => o.card === "S14")!;
    expect(ace.rating).toBe("risky");
    expect(ace.winChance).toBe(1);
    expect(ace.penaltyChance).toBeGreaterThan(0.4);
  });

  it("gerekçe kodları", () => {
    expect(codes(advice, "S14")).toEqual(expect.arrayContaining(["WINS_TRICK", "NEXT_PLAYER_MAY_DUMP"]));
    expect(codes(advice, "S10")).toEqual(expect.arrayContaining(["WONT_WIN_TRICK", "SHED_HIGH_CARD"]));
    expect(codes(advice, "S7")).toEqual(expect.arrayContaining(["WONT_WIN_TRICK", "KEEPS_HIGH_CARD"]));
    expect(codes(advice, "S2")).toEqual(expect.arrayContaining(["WONT_WIN_TRICK", "WASTES_LOW_CARD"]));
    const dump = advice.options.find((o) => o.card === "S14")!.reasons.find((r) => r.code === "NEXT_PLAYER_MAY_DUMP");
    expect(dump).toEqual({ code: "NEXT_PLAYER_MAY_DUMP", seat: 1, suit: "S", contract: "kupa", known: true, forced: true });
    // En iyi kartın açıklamasında da eli almanın tehlikesi anlatılır.
    expect(advice.options[0]!.reasons.map((r) => r.code)).toContain("NEXT_PLAYER_MAY_DUMP");
    expect(advice.facts).toContainEqual({ code: "PLAYER_VOID", seat: 1, suit: "S", card: "H2", trickIndex: 0, why: "didNotFollow" });
  });

  it("aynı görüş ve aynı tohum aynı öneriyi verir; çıktı düz JSON", () => {
    const again = adviseCard(v, legal, createRandom(7), quick);
    expect(again).toEqual(advice);
    expect(JSON.parse(JSON.stringify(advice))).toEqual(advice);
  });
});

describe("koç: diğer durumlar", () => {
  it("tek yasal kart: FORCED, hesap yok", () => {
    const v = view({ contract: "elAlmaz", hand: ["S2", "H3"], handCounts: [2, 2, 2, 2] });
    const advice = adviseCard(v, ["S2"], createRandom(1), quick);
    expect(advice.best).toBe("S2");
    expect(advice.samples).toBe(0);
    expect(codes(advice, "S2")).toEqual(["FORCED"]);
  });

  it("renk bitti çıkarımı gerçek olarak verilir (ilk kanıtıyla)", () => {
    const history: CompletedTrick[] = [
      { leader: 0, winner: 2, plays: [{ seat: 0, card: "C2" }, { seat: 1, card: "C9" }, { seat: 2, card: "C13" }, { seat: 3, card: "D2" }] },
    ];
    const hand: CardId[] = ["S2", "S3", "S4", "H2", "H3", "H4", "D3", "D4", "D5", "C3", "C4", "C5"];
    const v = view({ contract: "elAlmaz", hand, handCounts: [12, 12, 12, 12], trickHistory: history, currentTrick: { leader: 2, plays: [] }, turn: 2 });
    const advice = adviseCard({ ...v, turn: 0, currentTrick: { leader: 0, plays: [] } }, hand, createRandom(3), quick);
    expect(advice.facts).toContainEqual({ code: "PLAYER_VOID", seat: 3, suit: "C", card: "D2", trickIndex: 0, why: "didNotFollow" });
  });

  it("açılış: küçük kart güvenli, koz açmak koz çeker", () => {
    const hand: CardId[] = ["S2", "S14", "S13", "S12", "H2", "H3", "D2", "D3", "C2", "C3", "C4", "C5", "D4"];
    const elAlmaz = adviseCard(view({ contract: "elAlmaz", hand }), hand, createRandom(5), quick);
    expect(codes(elAlmaz, "S2")).toContain("LEAD_SAFE");
    expect(codes(elAlmaz, "S14")).toContain("LEAD_WINS");
    const rules = { ...CLASSIC_RULES, noTrumpLeadUntilBroken: false };
    const koz = adviseCard(view({ contract: "koz", trump: "S", rules, hand }), hand, createRandom(5), quick);
    expect(codes(koz, "S14")).toEqual(expect.arrayContaining(["DRAWS_TRUMPS", "LEAD_WINS"]));
  });

  it("renk yokken: ceza kartını atmak DUMPS_PENALTY, kozla kesmek RUFFS", () => {
    const hand: CardId[] = ["H12", "H5", "D2", "D3", "C9", "C10", "C11", "C12", "C13", "D4", "D5", "D6", "D7"];
    const trick = { leader: 1 as Seat, plays: [{ seat: 1 as Seat, card: "S9" as CardId }, { seat: 2 as Seat, card: "S10" as CardId }, { seat: 3 as Seat, card: "S3" as CardId }] };
    const kupa = adviseCard(view({ contract: "kupa", hand, currentTrick: trick, handCounts: [13, 12, 12, 12] }), hand, createRandom(2), quick);
    expect(kupa.best).toBe("H12");
    expect(codes(kupa, "H12")).toContain("DUMPS_PENALTY");
    const koz = adviseCard(
      view({ contract: "koz", trump: "H", hand, currentTrick: trick, handCounts: [13, 12, 12, 12] }),
      ["H12", "H5"],
      createRandom(2),
      quick,
    );
    expect(codes(koz, "H5")).toEqual(expect.arrayContaining(["RUFFS", "WINS_TRICK"]));
  });
});

describe("koç: kontrat önerisi", () => {
  it("uzun ve büyük maçalı elde koz ♠ önerir ve gerekçesi TRUMP_STRONG", () => {
    const hand: CardId[] = ["S14", "S13", "S12", "S11", "S10", "S9", "H14", "D14", "C14", "H2", "D2", "C2", "C3"];
    const v = view({ contract: null, phase: "select", hand, turn: null });
    const advice = adviseContract(v, ["koz", "elAlmaz", "kupa"], createRandom(4), quick);
    expect(advice.best).toEqual({ contract: "koz", trump: "S" });
    expect(advice.reasons[0]).toEqual({ code: "TRUMP_STRONG", suit: "S", length: 6, honors: ["S14", "S13", "S12", "S11"] });
    expect(advice.options.filter((o) => o.rating === "best")).toHaveLength(1);
  });

  it("yalnız ceza seçilebiliyorsa LOW_PENALTY", () => {
    const hand: CardId[] = ["S2", "S3", "S4", "S5", "H2", "H3", "H4", "D2", "D3", "D4", "C2", "C3", "C4"];
    const advice = adviseContract(view({ contract: null, phase: "select", hand, turn: null }), ["kupa", "kiz", "rifki"], createRandom(4), quick);
    expect(advice.reasons[0]!.code).toBe("LOW_PENALTY");
  });
});

describe("koç: gerçek oyunlarda", () => {
  it("her karar anında öneri yasal kartları kapsar ve bir tane En iyi verir", () => {
    const rng = createRandom(99);
    let checked = 0;
    for (const seed of [11, 12, 13]) {
      let state: GameState = createGame({ ...CLASSIC_RULES, firstHandsPenaltyOnly: 0 }, { seed, firstSelector: 0 }).state;
      for (let step = 0; step < 300 && state.phase !== "gameOver" && state.handIndex < 2; step++) {
        if (state.phase === "handComplete") {
          state = apply(state, { type: "nextHand" }).state;
          continue;
        }
        if (state.phase === "select") {
          const seat = state.selector;
          const legal = legalContracts(state, seat);
          if (seat === 0) {
            const advice = adviseContract(viewFor(state, 0), legal, rng, quick);
            expect(legal).toContain(advice.best.contract);
          }
          const choice = hardPolicy.chooseContract(viewFor(state, seat), legal, rng);
          state = apply(state, { type: "selectContract", seat, ...choice }).state;
          continue;
        }
        const seat = state.turn!;
        const legal = legalCards(state, seat);
        if (seat === 0) {
          const advice = adviseCard(viewFor(state, 0), legal, rng, { ...quick, samples: 10 });
          expect(advice.options.map((o) => o.card).sort()).toEqual([...legal].sort());
          expect(advice.options.filter((o) => o.rating === "best").map((o) => o.card)).toEqual([advice.best]);
          for (const o of advice.options) expect(o.reasons.length).toBeGreaterThan(0);
          checked++;
        }
        state = apply(state, { type: "playCard", seat, card: hardPolicy.chooseCard(viewFor(state, seat), legal, rng) }).state;
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});
