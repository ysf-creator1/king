import { describe, expect, it } from "vitest";
import {
  CLASSIC_RULES,
  CONTRACT_KINDS,
  DEFAULT_NATUREL_ORDER,
  PENALTY_KINDS,
  contractOptions,
  handTotal,
  handUnits,
  isPenaltyCard,
  scoreHand,
  unitsTaken,
  validateRules,
  ALL_CARD_IDS,
  type CompletedTrick,
  type ContractKind,
  type HandRecord,
  type Seat,
  type TableRules,
} from "../src/index.js";
import { rulesWith, sum } from "./helpers.js";

describe("Klasik King profili (KURALLAR §3, §5, §6, §7)", () => {
  it("belgedeki varsayılanlarla aynı", () => {
    expect(CLASSIC_RULES).toMatchObject({
      direction: "ccw",
      selectionMode: "secmeli",
      maxPerPenalty: 2,
      firstSelector: "twoOfDiamonds",
      firstHandsPenaltyOnly: 4,
      trumpMustRuff: true,
      trumpMustOvertake: true,
      overtakeScope: "trumpLed",
      noTrumpLeadUntilBroken: true,
      kingEndsGame: "off",
      misdealIfWeakTrumpHand: true,
      penaltyMustOvertake: false,
      noHeartLeadUntilBroken: true,
      mustDiscardPenaltyWhenVoid: true,
      mustDropPenaltyWhenBeaten: true,
      endWhenPenaltiesGone: true,
      scores: { elAlmaz: -50, kupa: -30, erkek: -60, kiz: -100, sonIki: -180, rifki: -320, koz: 50 },
    });
    expect(validateRules(CLASSIC_RULES)).toEqual([]);
  });

  it("naturel varsayılan sırası: 6 ceza, tekrar, 8 koz", () => {
    expect(DEFAULT_NATUREL_ORDER).toEqual([...PENALTY_KINDS, ...PENALTY_KINDS, ...Array(8).fill("koz")]);
  });

  it("kurallar düz JSON", () => {
    expect(JSON.parse(JSON.stringify(CLASSIC_RULES))).toEqual(CLASSIC_RULES);
  });
});

describe("validateRules", () => {
  it.each<[Partial<TableRules> | Record<string, unknown>, string]>([
    [{ direction: "up" }, "direction"],
    [{ maxPerPenalty: 1 }, "maxPerPenalty"],
    [{ firstHandsPenaltyOnly: 13 }, "firstHandsPenaltyOnly"],
    [{ firstHandsPenaltyOnly: 1.5 }, "firstHandsPenaltyOnly"],
    [{ kingEndsGame: 12 }, "kingEndsGame"],
    [{ naturelOrder: [] }, "naturelOrder"],
    [{ naturelOrder: ["kupa", "poker"] }, "naturelOrder"],
    [{ trumpMustRuff: "evet" }, "trumpMustRuff"],
    [{ scores: { ...CLASSIC_RULES.scores, koz: "50" } }, "scores"],
  ])("geçersiz: %o", (override, field) => {
    expect(validateRules({ ...CLASSIC_RULES, ...override } as TableRules)).toContain(field);
  });

  it.each([10, 11, 13, "off"] as const)("kingEndsGame %s geçerli", (k) => {
    expect(validateRules(rulesWith({ kingEndsGame: k }))).toEqual([]);
  });
});

describe("cezalı kartlar ve puanlar (KURALLAR §2)", () => {
  const count = (kind: ContractKind) => ALL_CARD_IDS.filter((c) => isPenaltyCard(kind, c)).length;

  it("destedeki cezalı kart sayıları", () => {
    expect(count("kupa")).toBe(13);
    expect(count("erkek")).toBe(8);
    expect(count("kiz")).toBe(4);
    expect(count("rifki")).toBe(1);
    expect(count("elAlmaz") + count("sonIki") + count("koz")).toBe(0);
    expect(isPenaltyCard("rifki", "H13")).toBe(true);
    expect(isPenaltyCard("erkek", "C11")).toBe(true);
    expect(isPenaltyCard("erkek", "C12")).toBe(false);
  });

  it("el toplamları belgedeki gibi", () => {
    const totals = Object.fromEntries(CONTRACT_KINDS.map((k) => [k, handTotal(k, CLASSIC_RULES)]));
    expect(totals).toEqual({ elAlmaz: -650, kupa: -390, erkek: -480, kiz: -400, sonIki: -360, rifki: -320, koz: 650 });
  });

  it("el başına dağıtılan birim sayısı (Hesaplayıcı doğrulaması)", () => {
    const units = Object.fromEntries(CONTRACT_KINDS.map((k) => [k, handUnits(k)]));
    expect(units).toEqual({ elAlmaz: 13, kupa: 13, erkek: 8, kiz: 4, sonIki: 2, rifki: 1, koz: 13 });
  });

  it("sıfır toplam: 12 ceza (her biri 2 kez) + 8 koz = 0", () => {
    const all = sum(PENALTY_KINDS.map((k) => 2 * handTotal(k, CLASSIC_RULES))) + 8 * handTotal("koz", CLASSIC_RULES);
    expect(sum(PENALTY_KINDS.map((k) => 2 * handTotal(k, CLASSIC_RULES)))).toBe(-5200);
    expect(all).toBe(0);
  });

  it("puan ayarları puanlamaya yansır", () => {
    const rules = rulesWith({ scores: { ...CLASSIC_RULES.scores, kiz: -75, koz: 40 } });
    expect(handTotal("kiz", rules)).toBe(-300);
    expect(handTotal("koz", rules)).toBe(520);
  });

  it("scoreHand: Son İki yalnız 12. ve 13. eli sayar", () => {
    const tricks: CompletedTrick[] = Array.from({ length: 13 }, (_, i) => ({
      leader: 0,
      plays: [],
      winner: (i === 11 ? 2 : i === 12 ? 3 : 1) as Seat,
    }));
    expect(scoreHand("sonIki", tricks, CLASSIC_RULES)).toEqual([0, 0, -180, -180]);
    expect(scoreHand("elAlmaz", tricks, CLASSIC_RULES)).toEqual([0, -550, -50, -50]);
  });

  it("unitsTaken: alınan / en çok sayısı kontrata göre", () => {
    const tricks: CompletedTrick[] = Array.from({ length: 13 }, (_, i) => ({
      leader: 0,
      plays: i === 0 ? [{ seat: 0, card: "H12" }, { seat: 1, card: "S12" }, { seat: 2, card: "H13" }, { seat: 3, card: "S11" }] : [],
      winner: (i === 11 ? 2 : i === 12 ? 3 : 1) as Seat,
    }));
    expect(unitsTaken("sonIki", tricks)).toEqual([0, 0, 1, 1]);
    expect(unitsTaken("koz", tricks)).toEqual([0, 11, 1, 1]);
    expect(unitsTaken("kiz", tricks)).toEqual([0, 2, 0, 0]);
    expect(unitsTaken("erkek", tricks)).toEqual([0, 2, 0, 0]);
    expect(unitsTaken("rifki", tricks)).toEqual([0, 1, 0, 0]);
    expect(unitsTaken("kupa", tricks)).toEqual([0, 2, 0, 0]);
  });
});

/** Geçmiş kaydı üretir: [seçen, kontrat] çiftleri. */
const hist = (pairs: [Seat, ContractKind][]): HandRecord[] =>
  pairs.map(([selector, contract], handIndex) => ({
    handIndex,
    selector,
    contract,
    trump: contract === "koz" ? "S" : null,
    scores: [0, 0, 0, 0],
    tricksPlayed: 13,
  }));

describe("seçim hakları (KURALLAR §3)", () => {
  it("ilk 4 elde yalnız ceza (Klasik: firstHandsPenaltyOnly 4)", () => {
    expect(contractOptions(CLASSIC_RULES, [], 0, 0)).toEqual([...PENALTY_KINDS]);
    expect(contractOptions(CLASSIC_RULES, hist([[0, "kupa"]]), 1, 1)).not.toContain("koz");
    expect(contractOptions(CLASSIC_RULES, hist([[0, "kupa"], [1, "kiz"], [2, "erkek"]]), 3, 3)).not.toContain("koz");
    expect(contractOptions(CLASSIC_RULES, hist([[0, "kupa"], [1, "kiz"], [2, "erkek"], [3, "elAlmaz"]]), 4, 0)).toContain("koz");
  });

  it("firstHandsPenaltyOnly 5: ilk 5 elde koz yok", () => {
    const rules = rulesWith({ firstHandsPenaltyOnly: 5 });
    expect(contractOptions(rules, [], 4, 0)).not.toContain("koz");
    expect(contractOptions(rules, [], 5, 0)).toContain("koz");
  });

  it("firstHandsPenaltyOnly 0 (kapalı): ilk elde koz seçilebilir", () => {
    expect(contractOptions(rulesWith({ firstHandsPenaltyOnly: 0 }), [], 0, 0)).toContain("koz");
  });

  it("3 ceza hakkı bitince yalnız koz", () => {
    const h = hist([
      [0, "kupa"],
      [1, "kiz"],
      [0, "erkek"],
      [1, "rifki"],
      [0, "sonIki"],
    ]);
    expect(contractOptions(CLASSIC_RULES, h, 5, 0)).toEqual(["koz"]);
  });

  it("2 koz hakkı bitince yalnız ceza", () => {
    const h = hist([
      [1, "kupa"],
      [0, "koz"],
      [0, "koz"],
    ]);
    expect(contractOptions(CLASSIC_RULES, h, 3, 0)).toEqual([...PENALTY_KINDS]);
  });

  it("aynı ceza en fazla 2 kez (kimin seçtiğinden bağımsız)", () => {
    const h = hist([
      [0, "rifki"],
      [1, "rifki"],
    ]);
    expect(contractOptions(CLASSIC_RULES, h, 2, 2)).not.toContain("rifki");
    expect(contractOptions(rulesWith({ maxPerPenalty: 3 }), h, 2, 2)).toContain("rifki");
  });

  it("naturel: sıradaki kontrat sabit", () => {
    const rules = rulesWith({ selectionMode: "naturel" });
    expect(contractOptions(rules, [], 0, 3)).toEqual(["elAlmaz"]);
    expect(contractOptions(rules, [], 12, 3)).toEqual(["koz"]);
    expect(contractOptions(rules, [], 20, 3)).toEqual([]);
  });
});
