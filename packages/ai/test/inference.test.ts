import {
  CLASSIC_RULES,
  SEATS,
  apply,
  createGame,
  createRandom,
  legalCards,
  suitOf,
  viewFor,
  type CardId,
  type CompletedTrick,
  type ContractKind,
  type PlayerView,
  type Seat,
  type Suit,
  type TableRules,
} from "@king/engine";
import { describe, expect, it } from "vitest";
import { easyPolicy, hardPolicy, infer, type InferenceReason } from "../src/index.js";
import { bestTrump } from "../src/contractChoice.js";

/** Elle kurulmuş görüş: yalnız çıkarımın kullandığı alanlar anlamlı. */
function view(partial: Partial<PlayerView> & Pick<PlayerView, "contract" | "hand">): PlayerView {
  const base = viewFor(createGame(CLASSIC_RULES, { seed: 1, firstSelector: 0 }).state, 0);
  return {
    ...base,
    phase: "play",
    trump: null,
    currentTrick: { leader: 0, plays: [] },
    trickHistory: [],
    handCounts: [13, 13, 13, 13],
    ...partial,
  };
}

function trick(leader: Seat, cards: readonly CardId[], winner: Seat): CompletedTrick {
  return { leader, winner, plays: cards.map((card, i) => ({ seat: ((leader + i) % 4) as Seat, card })) };
}

const reasons = (v: PlayerView, seat: Seat): InferenceReason[] => infer(v).facts.filter((f) => f.seat === seat).map((f) => f.reason);

describe("çıkarım: senaryolar", () => {
  const hand: CardId[] = ["S2", "S3", "D2", "D3", "D4", "C2", "C3", "C4", "C5", "H2", "H3", "H4", "D5"];

  it("rengi izlemeyen oyuncunun o rengi yoktur (renk bitti)", () => {
    const v = view({ contract: "elAlmaz", hand: hand.slice(1), handCounts: [12, 12, 12, 12], trickHistory: [trick(0, ["S2", "S9", "D9", "S10"], 3)] });
    const inf = infer(v);
    expect(inf.voids[2]).toContain("S");
    expect(inf.voids[1]).not.toContain("S");
    expect(inf.possible[2].some((c) => suitOf(c) === "S")).toBe(false);
    expect(reasons(v, 2)).toEqual(["didNotFollow"]);
  });

  it.each([true, false])("Kupa Almaz: renk yokken kupa atmayanın kupası yoktur (mustDiscardPenaltyWhenVoid=%s)", (rule) => {
    const rules: TableRules = { ...CLASSIC_RULES, mustDiscardPenaltyWhenVoid: rule };
    const v = view({ contract: "kupa", rules, hand: hand.slice(1), handCounts: [12, 12, 12, 12], trickHistory: [trick(0, ["S2", "S9", "D9", "S10"], 3)] });
    expect(infer(v).voids[2].includes("H")).toBe(rule);
    expect(reasons(v, 2).includes("noPenaltyDiscard")).toBe(rule);
  });

  it.each([true, false])("Koz: renk yokken koz atmayanın kozu yoktur (trumpMustRuff=%s)", (rule) => {
    const rules: TableRules = { ...CLASSIC_RULES, trumpMustRuff: rule };
    const v = view({ contract: "koz", trump: "H", rules, hand: hand.slice(1), handCounts: [12, 12, 12, 12], trickHistory: [trick(0, ["S2", "S9", "D9", "S10"], 3)] });
    expect(infer(v).voids[2].includes("H")).toBe(rule);
  });

  it.each([true, false])("Koz: kozla açılan elde küçük koz atanın daha büyük kozu yoktur (trumpMustOvertake=%s)", (rule) => {
    const rules: TableRules = { ...CLASSIC_RULES, trumpMustOvertake: rule, noTrumpLeadUntilBroken: false };
    const v = view({
      contract: "koz",
      trump: "S",
      rules,
      hand: hand.filter((c) => c !== "S3"),
      handCounts: [12, 12, 12, 12],
      trickHistory: [trick(0, ["S3", "S12", "S9", "S14"], 3)],
    });
    const inf = infer(v);
    // 2. koltuk S12'den sonra S9 attı: yükseltme zorunluysa S13'ü yok (S14 3. koltukta oynandı).
    expect(inf.possible[2].includes("S13")).toBe(!rule);
    expect(inf.possible[1].includes("S13")).toBe(true);
  });

  it.each(["trumpLed", "anyTrump"] as const)("Koz: kesmede yükseltme kapsamı %s", (scope) => {
    const rules: TableRules = { ...CLASSIC_RULES, trumpMustOvertake: true, overtakeScope: scope };
    // 1. koltuk maçasızken H10 ile kesti, 2. koltuk maçasızken H6 ile kesti.
    const v = view({ contract: "koz", trump: "H", rules, hand: hand.slice(1), handCounts: [12, 12, 12, 12], trickHistory: [trick(0, ["S2", "H10", "H6", "S9"], 1)] });
    const inf = infer(v);
    expect(inf.possible[2].includes("H12")).toBe(scope === "trumpLed");
    expect(inf.possible[2].includes("H5")).toBe(true);
  });

  it.each([true, false])("Kız Almaz: büyük kart yerdeyken kızını bırakmayanın o renkte kızı yoktur (mustDropPenaltyWhenBeaten=%s)", (rule) => {
    const rules: TableRules = { ...CLASSIC_RULES, mustDropPenaltyWhenBeaten: rule };
    const v = view({ contract: "kiz", rules, hand: hand.slice(1), handCounts: [12, 12, 12, 12], trickHistory: [trick(0, ["S2", "S14", "S5", "S7"], 1)] });
    const inf = infer(v);
    expect(inf.possible[2].includes("S12")).toBe(!rule);
    expect(inf.possible[3].includes("S12")).toBe(!rule);
    expect(inf.possible[2].includes("S13")).toBe(true);
  });

  it.each([true, false])("Ceza oyunu: büyük atma zorunluyken küçük atanın daha büyüğü yoktur (penaltyMustOvertake=%s)", (rule) => {
    const rules: TableRules = { ...CLASSIC_RULES, penaltyMustOvertake: rule };
    const v = view({ contract: "elAlmaz", rules, hand: hand.slice(1), handCounts: [12, 12, 12, 12], trickHistory: [trick(0, ["S2", "S10", "S5", "S12"], 3)] });
    const inf = infer(v);
    expect(inf.possible[2].includes("S11")).toBe(!rule);
    expect(inf.possible[2].includes("S4")).toBe(true);
  });

  it.each([
    ["koz", "noTrumpLeadUntilBroken"],
    ["kupa", "noHeartLeadUntilBroken"],
    ["rifki", "noHeartLeadUntilBroken"],
  ] as const)("%s: kırılmadan o renkle açanın başka rengi yoktur (%s)", (contract, flag) => {
    for (const rule of [true, false]) {
      const rules: TableRules = { ...CLASSIC_RULES, [flag]: rule };
      const v = view({
        contract: contract as ContractKind,
        trump: contract === "koz" ? "H" : null,
        rules,
        hand: ["S2", "S3", "S4", "D2", "D3", "D4", "D5", "C2", "C3", "C4", "C5", "C6", "C7"],
        handCounts: [13, 12, 13, 13],
        currentTrick: { leader: 1, plays: [{ seat: 1, card: "H9" }] },
      });
      const inf = infer(v);
      expect(inf.voids[1].includes("S")).toBe(rule);
      if (rule) expect(inf.possible[1].every((c) => suitOf(c) === "H")).toBe(true);
    }
  });

  it("kesin kartlar: başka kimsede olamayan kart, olabileceği tek oyuncudadır", () => {
    // 1. ve 2. koltuk maça izlemedi → kalan maçalar 3. koltukta.
    const v = view({ contract: "elAlmaz", hand: hand.slice(1), handCounts: [12, 12, 12, 12], trickHistory: [trick(0, ["S2", "D9", "D10", "S9"], 3)] });
    const inf = infer(v);
    expect(inf.certain[3]).toContain("S14");
    expect(inf.possible[1]).not.toContain("S14");
  });

  it("bilinmeyen kartlar = 52 − oynananlar − kendi elin", () => {
    const v = view({ contract: "elAlmaz", hand: hand.slice(1), handCounts: [12, 12, 12, 12], trickHistory: [trick(0, ["S2", "S9", "D9", "S10"], 3)] });
    const inf = infer(v);
    expect(inf.unknown).toHaveLength(52 - 4 - 12);
    expect(inf.unknown.some((c) => hand.includes(c))).toBe(false);
  });
});

const RULE_VARIANTS: readonly [string, TableRules][] = [
  ["klasik", CLASSIC_RULES],
  [
    "her şey açık",
    { ...CLASSIC_RULES, trumpMustOvertake: true, overtakeScope: "anyTrump", penaltyMustOvertake: true, mustDiscardPenaltyWhenVoid: true },
  ],
  [
    "her şey kapalı",
    {
      ...CLASSIC_RULES,
      trumpMustRuff: false,
      trumpMustOvertake: false,
      noTrumpLeadUntilBroken: false,
      noHeartLeadUntilBroken: false,
      mustDiscardPenaltyWhenVoid: false,
      mustDropPenaltyWhenBeaten: false,
      penaltyMustOvertake: false,
      endWhenPenaltiesGone: false,
    },
  ],
  ["yükseltme kesmede de, koz zorunlu değil", { ...CLASSIC_RULES, trumpMustRuff: false, overtakeScope: "anyTrump", direction: "cw" }],
];

const KINDS: readonly ContractKind[] = ["elAlmaz", "kupa", "erkek", "kiz", "sonIki", "rifki", "koz"];

describe("çıkarım: gerçek ellerle asla çelişmez", () => {
  it.each(RULE_VARIANTS)("%s", (_name, base) => {
    const rules: TableRules = { ...base, firstHandsPenaltyOnly: 0, misdealIfWeakTrumpHand: false, firstSelector: "manual" };
    let facts = 0;
    let checks = 0;
    for (let deal = 0; deal < 42; deal++) {
      const contract = KINDS[deal % KINDS.length]!;
      const selector = (deal % 4) as Seat;
      let state = createGame(rules, { seed: 77 + deal, firstSelector: selector }).state;
      const trump: Suit | null = contract === "koz" ? bestTrump(state.hands[selector]).trump : null;
      state = apply(state, { type: "selectContract", seat: selector, contract, trump }).state;
      const rng = createRandom(deal);
      // Zor ve Kolay karışık: hem bilinçli hem rastgele hamleler.
      const policy = (s: Seat) => (s % 2 === 0 ? hardPolicy : easyPolicy);
      while (state.phase === "play") {
        const seat = state.turn!;
        const watcher = ((seat + 1 + (deal % 3)) % 4) as Seat;
        const inf = infer(viewFor(state, watcher));
        checks++;
        facts += inf.facts.length;
        for (const s of SEATS) {
          const real = state.hands[s];
          expect(real.every((c) => inf.possible[s].includes(c))).toBe(true);
          expect(inf.certain[s].every((c) => real.includes(c))).toBe(true);
          expect(inf.possible[s].length).toBeGreaterThanOrEqual(real.length);
        }
        const card = policy(seat).chooseCard(viewFor(state, seat), legalCards(state, seat), rng);
        state = apply(state, { type: "playCard", seat, card }).state;
      }
    }
    expect(checks).toBeGreaterThan(1000);
    expect(facts).toBeGreaterThan(500);
  });
});
