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
  aimAlternative,
  aimOf,
  cardClasses,
  createExpertPolicy,
  fitsAim,
  againstAim,
  hardPolicy,
  rate,
  type CardAdvice,
  type CoachOptions,
  type Reason,
  type ReasonCode,
} from "../src/index.js";
import { bestTrump } from "../src/contractChoice.js";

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

const NEGATIVE: readonly ReasonCode[] = ["KEEPS_HIGH_CARD", "WASTES_LOW_CARD", "WASTES_HIGH_CARD", "OVERKILL"];

describe("koç: derece", () => {
  const r = (loss: number, noise = 0, penaltyChance = 0, bestPenaltyChance = 0) => ({ loss, noise, penaltyChance, bestPenaltyChance });

  it("eşikler: ≤5 İyi, 5–30 Zayıf, >30 Riskli; en iyi her zaman En iyi", () => {
    expect(rate(r(0, 0, 0.9), true)).toBe("best");
    expect(rate(r(5), false)).toBe("good");
    expect(rate(r(6), false)).toBe("weak");
    expect(rate(r(30, 0, 0.4), false)).toBe("weak");
    expect(rate(r(31), false)).toBe("risky");
    expect(rate(r(10), false, { good: 10, weak: 20, riskyPenaltyChance: 0.5, z: 2 })).toBe("good");
  });

  it("kayıp örnekleme gürültüsü içindeyse İyi (belirgin değil)", () => {
    expect(rate(r(12, 6), false)).toBe("good");
    expect(rate(r(12, 5.9), false)).toBe("weak");
    expect(rate(r(40, 25), false)).toBe("good");
  });

  it("ceza olasılığı yüksek seçenek yalnız önerilenden belirgin tehlikeliyse Riskli", () => {
    expect(rate(r(6, 0, 0.41, 0), false)).toBe("risky");
    // Önerilen de aynı cezayı yiyorsa yalnız bu yüzden Riskli olmaz.
    expect(rate(r(6, 0, 0.9, 0.8), false)).toBe("weak");
  });
});

describe("koç: eş kartlar", () => {
  it("aralarında görülmemiş kart yoksa tek seçenek; yerdeki kart yalnız eli alan/almayan ayrımında önemli", () => {
    const history: CompletedTrick[] = [
      { leader: 1, winner: 2, plays: [{ seat: 1, card: "S3" }, { seat: 2, card: "S8" }, { seat: 3, card: "S4" }, { seat: 0, card: "S5" }] },
    ];
    const hand: CardId[] = ["S2", "S7", "S10", "S14", "H2", "H3", "D2", "D3", "C2", "C3", "C4", "C5"];
    const v = view({
      contract: "kupa",
      hand,
      handCounts: [12, 11, 11, 12],
      trickHistory: history,
      currentTrick: { leader: 2, plays: [{ seat: 2, card: "S9" }, { seat: 3, card: "S12" }] },
    });
    // ♠2–♠7 arası (♠6) rakipte olabilir; ♠7–♠10 arası (♠8 çıktı, ♠9 yerde) yok ve ikisi de ♠Q'yu geçmez.
    expect(cardClasses(v, ["S2", "S7", "S10", "S14"])).toEqual([["S2"], ["S7", "S10"], ["S14"]]);
    // Yerdeki ♠J ikisini ayırır: ♠10 eli almaz, ♠Q alır.
    const split = view({ contract: "kupa", hand: ["S10", "S12", "H2"], handCounts: [3, 2, 3, 3], currentTrick: { leader: 1, plays: [{ seat: 1, card: "S11" }] } });
    expect(cardClasses({ ...split, trickHistory: [] }, ["S10", "S12"])).toEqual([["S10"], ["S12"]]);
  });

  it("Kız Almaz: kız diğer kartlarla eş olmaz (ceza durumu farklı)", () => {
    const v = view({ contract: "kiz", hand: ["S11", "S12", "S13", "H2"], handCounts: [4, 4, 4, 4] });
    expect(cardClasses(v, ["S11", "S12", "S13"])).toEqual([["S11"], ["S12"], ["S13"]]);
    const hearts = view({ contract: "elAlmaz", hand: ["S11", "S12", "S13", "H2"], handCounts: [4, 4, 4, 4] });
    expect(cardClasses(hearts, ["S11", "S12", "S13"])).toEqual([["S11", "S12", "S13"]]);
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

  it("her yasal kart bir seçenekte (eşlerle), tek bir En iyi", () => {
    expect(advice.options.flatMap((o) => [o.card, ...o.equivalents]).sort()).toEqual(["S10", "S14", "S2", "S7"]);
    // ♠7 ile ♠10 eş: aralarındaki ♠8 çıktı, ♠9 yerde; ikisi de ♠Q'yu geçmez. Cezada büyüğü gösterilir.
    expect(advice.options.find((o) => o.card === "S10")!.equivalents).toEqual(["S7"]);
    expect(advice.options.filter((o) => o.rating === "best")).toHaveLength(1);
    expect(advice.options[0]!.card).toBe(advice.best);
  });

  it("eli alan ♠A riskli; en iyi kart eli almayan bir maça", () => {
    expect(["S10", "S2"]).toContain(advice.best);
    const ace = advice.options.find((o) => o.card === "S14")!;
    expect(ace.rating).toBe("risky");
    expect(ace.winChance).toBe(1);
    expect(ace.penaltyChance).toBeGreaterThan(0.4);
  });

  it("gerekçe kodları", () => {
    expect(codes(advice, "S14")).toEqual(expect.arrayContaining(["WINS_TRICK", "NEXT_PLAYER_MAY_DUMP"]));
    const dump = advice.options.find((o) => o.card === "S14")!.reasons.find((r) => r.code === "NEXT_PLAYER_MAY_DUMP");
    expect(dump).toMatchObject({ code: "NEXT_PLAYER_MAY_DUMP", seat: 1, suit: "S", contract: "kupa", known: true, forced: true });
    expect(dump!.code === "NEXT_PLAYER_MAY_DUMP" && dump!.chance).toBeGreaterThan(40);
    // Önerilen kart eli almaz: başkasının uyarısı onun gerekçesi değil; yerine "sana gelmez".
    const bestCodes = advice.options[0]!.reasons.map((r) => r.code);
    expect(bestCodes).toContain("WONT_WIN_TRICK");
    expect(bestCodes).toContain("DUMP_AVOIDED");
    expect(bestCodes).not.toContain("NEXT_PLAYER_MAY_DUMP");
    for (const code of NEGATIVE) expect(bestCodes).not.toContain(code);
    const other = advice.best === "S10" ? "S2" : "S10";
    expect(codes(advice, other)).toContain("WONT_WIN_TRICK");
    expect(advice.facts).toContainEqual({ code: "PLAYER_VOID", seat: 1, suit: "S", card: "H2", trickIndex: 0, why: "didNotFollow" });
  });

  it("mustDiscardPenaltyWhenVoid kapalıyken uyarı 'atabilir' (zorunlu değil) der", () => {
    const off = adviseCard({ ...v, rules: { ...v.rules, mustDiscardPenaltyWhenVoid: false } }, legal, createRandom(7), quick);
    const dump = off.options.flatMap((o) => o.reasons).find((r) => r.code === "NEXT_PLAYER_MAY_DUMP");
    expect(dump).toBeDefined();
    expect(dump!.code === "NEXT_PLAYER_MAY_DUMP" && dump!.forced).toBe(false);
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
    // ♠A rengin en büyüğü: eli kesin alır.
    expect(elAlmaz.options.find((o) => o.card === "S14")!.reasons).toContainEqual({ code: "WINS_TRICK", card: "S14", certain: true, chance: 100 });
    const rules = { ...CLASSIC_RULES, noTrumpLeadUntilBroken: false };
    const koz = adviseCard(view({ contract: "koz", trump: "S", rules, hand }), hand, createRandom(5), quick);
    // Kozda eş kartların (♠Q=♠K=♠A) en küçüğü gösterilir; büyükleri saklanır.
    expect(koz.options.find((o) => o.card === "S12")!.equivalents).toEqual(["S13", "S14"]);
    expect(codes(koz, "S12")).toEqual(expect.arrayContaining(["DRAWS_TRUMPS", "WINS_TRICK"]));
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

  it("koz: yerdeki büyük kozun altında kozlamak 'kozlarsın' değil, 'eli almaz'", () => {
    const hand: CardId[] = ["H12", "H5", "D2", "D3", "C9", "C10", "C11", "C12", "C13", "D4", "D5", "D6", "D7"];
    const trick = { leader: 1 as Seat, plays: [{ seat: 1 as Seat, card: "S9" as CardId }, { seat: 2 as Seat, card: "H10" as CardId }, { seat: 3 as Seat, card: "S3" as CardId }] };
    const koz = adviseCard(view({ contract: "koz", trump: "H", hand, currentTrick: trick, handCounts: [13, 12, 12, 12] }), ["H12", "H5"], createRandom(2), quick);
    expect(koz.best).toBe("H12");
    expect(codes(koz, "H12")).toEqual(expect.arrayContaining(["RUFFS", "WINS_TRICK"]));
    expect(codes(koz, "H5")).toEqual(["WONT_WIN_TRICK"]);
  });

  it("Son İki: son iki elden önce eli almak cezasız (CLEAN_TRICK), büyük kart erir", () => {
    const hand: CardId[] = ["S14", "S2", "H2", "H3", "D2", "D3", "D4", "C2", "C3", "C4", "C5", "C6", "D5"];
    const trick = { leader: 1 as Seat, plays: [{ seat: 1 as Seat, card: "S9" as CardId }, { seat: 2 as Seat, card: "S10" as CardId }, { seat: 3 as Seat, card: "S3" as CardId }] };
    const advice = adviseCard(view({ contract: "sonIki", hand, currentTrick: trick, handCounts: [13, 12, 12, 12] }), ["S14", "S2"], createRandom(3), quick);
    const ace = advice.options.find((o) => o.card === "S14")!;
    expect(ace.reasons).toContainEqual({ code: "CLEAN_TRICK", contract: "sonIki", chance: 0, lead: false });
    expect(ace.reasons.map((r) => r.code)).toContain("SHED_HIGH_CARD");
    expect(ace.penaltyChance).toBe(0);
  });

  it("kanıt yanlış renge bağlanmaz: Kız Almaz'da kız atmamak karo yokluğu demek değildir", () => {
    const history: CompletedTrick[] = [
      { leader: 0, winner: 0, plays: [{ seat: 0, card: "S13" }, { seat: 1, card: "D3" }, { seat: 2, card: "S8" }, { seat: 3, card: "S6" }] },
    ];
    const hand: CardId[] = ["S2", "S3", "S4", "H2", "H3", "H4", "D5", "D4", "C5", "C3", "C4", "C2"];
    const v = view({ contract: "kiz", hand, handCounts: [12, 12, 12, 12], trickHistory: history });
    const advice = adviseCard(v, hand, createRandom(3), quick);
    const seat1 = advice.facts.filter((f) => f.code === "PLAYER_VOID" && f.seat === 1);
    expect(seat1).toContainEqual({ code: "PLAYER_VOID", seat: 1, suit: "S", card: "D3", trickIndex: 0, why: "didNotFollow" });
    expect(seat1.some((f) => f.code === "PLAYER_VOID" && f.suit === "D")).toBe(false);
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

  it("ceza oyununda gerekçe: bu kartlarla beklenen puan ve ortalama kartlarla pay", () => {
    const hand: CardId[] = ["S2", "S3", "S4", "S5", "H2", "H3", "H4", "D2", "D3", "D4", "C2", "C3", "C4"];
    const advice = adviseContract(view({ contract: null, phase: "select", hand, turn: null }), ["kupa", "kiz", "rifki"], createRandom(4), quick);
    const value = advice.reasons[0]!;
    expect(value.code).toBe("CONTRACT_VALUE");
    if (value.code !== "CONTRACT_VALUE") return;
    expect(value.contract).toBe(advice.best.contract);
    const best = advice.options.find((o) => o.rating === "best")!;
    expect(value.expected).toBe(best.expected);
    // Küçük kartlı elde ceza ortalamadan az.
    expect(value.expected).toBeGreaterThan(value.fair);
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
          expect(advice.options.flatMap((o) => [o.card, ...o.equivalents]).sort()).toEqual([...legal].sort());
          expect(advice.options.filter((o) => o.rating === "best").map((o) => o.card)).toEqual([advice.best]);
          for (const o of advice.options) expect(o.reasons.length).toBeGreaterThan(0);
          // Önerilen kartta onu kötüleyen gerekçe yok; "%0 eli alır" gibi çelişkili olasılık yok.
          for (const code of NEGATIVE) expect(advice.options[0]!.reasons.map((r) => r.code)).not.toContain(code);
          for (const r of advice.options.flatMap((o) => o.reasons)) {
            if (r.code === "MAY_WIN_TRICK") expect(r.chance).toBeGreaterThanOrEqual(3);
          }
          checked++;
        }
        state = apply(state, { type: "playCard", seat, card: hardPolicy.chooseCard(viewFor(state, seat), legal, rng) }).state;
      }
    }
    expect(checked).toBeGreaterThan(20);
  });
});

describe("koç: eşitlikte oyunun amacı", () => {
  /** Sentetik simülasyon: seçenek başına ortalama ve sabit farklı örnekler (gürültü `spread`). Ceza olasılığı verilmezse eli alma olasılığı. */
  function sim(means: number[], wins: number[], spread = 0, penalties: number[] = wins) {
    const n = 40;
    const totals = means.map((m, i) => Float64Array.from({ length: n }, (_, k) => m + (i === 0 ? 0 : (k % 2 === 0 ? spread : -spread))));
    return { n, totals, mean: means, win: wins, penalty: penalties };
  }

  it("kozda eli almayan en iyiye eşit, eli kesin alan seçenek seçilir", () => {
    expect(aimAlternative(sim([100, 98], [0.1, 1]), 0, "win", 50)).toBe(1);
    // Fark belirgin (20 puan, gürültü yok): en iyi kalır.
    expect(aimAlternative(sim([100, 80], [0.1, 1]), 0, "win", 50)).toBe(-1);
  });

  it("El Almaz'da eli alan en iyiye eşit, eli almayan seçenek seçilir; amaca uyanların en iyisi", () => {
    expect(aimAlternative(sim([-50, -53, -52], [0.8, 0, 0.05]), 0, "avoidTricks", -50)).toBe(2);
    // En iyi zaten amaca uyuyorsa ya da amaç yoksa (Son İki'nin başı) değişmez.
    expect(aimAlternative(sim([-50, -51], [0.05, 0]), 0, "avoidTricks", -50)).toBe(-1);
    expect(aimAlternative(sim([-50, -51], [0.8, 0]), 0, null, -180)).toBe(-1);
  });

  it("cezalı kartlı oyunlarda ölçü ceza: temiz eli alan en iyi kalır, ceza yiyebilen en iyinin yerine cezasız seçenek", () => {
    // Kız: en iyi seçenek eli kesin alıyor ama ceza yemiyor (büyük kartı temiz elde eritiyor): değişmez.
    expect(aimAlternative(sim([-40, -42], [1, 0], 0, [0, 0]), 0, "avoidPenalties", -100)).toBe(-1);
    // %40 olasılıkla kız yiyebilen en iyi, 3 puan geride ve ceza riski olmayan seçeneğe bırakılır.
    expect(aimAlternative(sim([-40, -43], [0.6, 0], 0, [0.4, 0]), 0, "avoidPenalties", -100)).toBe(1);
    // Amaca uyan seçenek de %10 ceza riski taşıyorsa (eşik %5) seçilmez.
    expect(aimAlternative(sim([-40, -43], [0.6, 0.3], 0, [0.4, 0.1]), 0, "avoidPenalties", -100)).toBe(-1);
  });

  it("pay gürültüyle büyür ama kontrat biriminin yarısını geçmez", () => {
    // Eşli farkın standart hatası 100/√40 ≈ 16: 20 puan geride kalan 2σ içinde (kozda üst sınır 25).
    expect(aimAlternative(sim([0, -20], [0.1, 1], 100), 0, "win", 50)).toBe(1);
    // Aynı gürültüde Kupa'da (birim 30) üst sınır 15: seçilmez.
    expect(aimAlternative(sim([0, -20], [0.8, 0], 100), 0, "avoidPenalties", -30)).toBe(-1);
  });

  it("amaç: koz eli almak, El Almaz ve Son İki'nin son iki eli el almamak, cezalı kartlı oyunlar ceza yememek", () => {
    const base = view({ contract: "kupa", hand: ["S2"] });
    expect(aimOf({ ...base, contract: "koz", trump: "S" })).toBe("win");
    expect(aimOf({ ...base, contract: "elAlmaz" })).toBe("avoidTricks");
    for (const contract of ["kupa", "erkek", "kiz", "rifki"] as const) expect(aimOf({ ...base, contract })).toBe("avoidPenalties");
    expect(aimOf({ ...base, contract: "sonIki" })).toBeNull();
    const ten = Array.from({ length: 11 }, (): CompletedTrick => ({ leader: 0, winner: 0, plays: [] }));
    expect(aimOf({ ...base, contract: "sonIki", trickHistory: ten })).toBe("avoidTricks");
  });
});

describe("koç: öneri = Ekstra zor'un hamlesi; amaca ters öneriler gerekçeli", () => {
  const RULES = { ...CLASSIC_RULES, firstHandsPenaltyOnly: 0, misdealIfWeakTrumpHand: false, firstSelector: "manual" as const };
  const SAMPLES = 40;
  const coachOptions: CoachOptions = { ...quick, samples: SAMPLES };
  const expert = createExpertPolicy({ samples: SAMPLES, selectionSamples: 6, timeBudgetMs: 0 });
  const found = new Map<ReasonCode, Reason[]>();
  let decisions = 0;

  // Her kontrattan iki el (+ kozda saklanan kartın görüldüğü bir el); 0. koltuğun her kararı.
  // Diğer koltuklarda Zor (hızlı).
  const kinds = ["elAlmaz", "kupa", "erkek", "kiz", "sonIki", "rifki", "koz"] as const;
  const deals = [...kinds, ...kinds].map((contract, h) => ({ contract, seed: 5000 + h * 7919, selector: (h % 4) as Seat }));
  deals.push({ contract: "koz", seed: 16_919, selector: 1 });
  for (const { contract, seed, selector } of deals) {
    let state: GameState = createGame(RULES, { seed, firstSelector: selector }).state;
    const trump = contract === "koz" ? bestTrump(state.hands[selector]).trump : null;
    state = apply(state, { type: "selectContract", seat: selector, contract, trump }).state;
    const rng = createRandom(seed);
    while (state.phase === "play") {
      const seat = state.turn!;
      const legal = legalCards(state, seat);
      const v = viewFor(state, seat);
      if (seat === 0 && legal.length > 1) {
        const at = seed + v.trickHistory.length * 13;
        const advice = adviseCard(v, legal, createRandom(at), coachOptions);
        const botCard = expert.chooseCard(v, legal, createRandom(at));
        it(`${contract} ${v.trickHistory.length + 1}. el: öneri botun kartı, amaca uyan İyi seçenek varken amaca ters değil`, () => {
          expect(advice.best).toBe(botCard);
          const best = advice.options[0]!;
          const aim = aimOf(v);
          if (aim === null || !againstAim(aim, best.winChance, best.penaltyChance)) return;
          const cap = Math.abs(v.rules.scores[contract]) / 2;
          for (const o of advice.options.slice(1)) {
            if (fitsAim(aim, o.winChance, o.penaltyChance) && o.rating === "good") expect(o.loss).toBeGreaterThan(cap);
          }
        });
        decisions++;
        for (const r of advice.options[0]!.reasons) {
          if (r.code === "WINS_LATER_ANYWAY" || r.code === "KEEPS_WINNER" || r.code === "AIM_TIEBREAK") {
            found.set(r.code, [...(found.get(r.code) ?? []), r]);
            // Gerekçe öneriyi açıklar: başta (AIM_TIEBREAK hesabın özetinden hemen sonra).
            const head = advice.options[0]!.reasons;
            if (r.code === "AIM_TIEBREAK") expect(head[head.indexOf(r) - 1]!.code).toBe("EXPECTED");
            else expect(head[0]).toBe(r);
          }
        }
      }
      state = apply(state, { type: "playCard", seat, card: hardPolicy.chooseCard(v, legal, rng) }).state;
    }
  }

  it("yeterince karar denendi ve yeni gerekçelerin hepsi göründü", () => {
    expect(decisions).toBeGreaterThan(100);
    expect([...found.keys()].sort()).toEqual(["AIM_TIEBREAK", "KEEPS_WINNER", "WINS_LATER_ANYWAY"]);
  });

  it("'nasılsa el alır': olasılık ≥ %50; kozda saklanan kart eli kesin alan kart", () => {
    for (const r of found.get("WINS_LATER_ANYWAY") ?? []) {
      if (r.code !== "WINS_LATER_ANYWAY") continue;
      expect(r.chance).toBeGreaterThanOrEqual(50);
      expect(r.card).not.toBe(r.instead);
      // Cezalı kartlı oyunlarda sonraki el şimdikinden pahalı.
      if (r.contract !== "elAlmaz" && r.contract !== "sonIki") expect(r.later).toBeLessThan(r.now);
    }
    for (const r of found.get("KEEPS_WINNER") ?? []) if (r.code === "KEEPS_WINNER") expect(r.chance).toBeGreaterThanOrEqual(50);
  });
});
