/** Rastgele masa ayarlarıyla partiler: her ayar birleşiminde kural ihlali ve toplam hatası yok. */
import { expect, it } from "vitest";
import { CLASSIC_RULES, PENALTY_KINDS, type ContractKind, type TableRules } from "../src/index.js";
import { playMany, rigged } from "./helpers.js";
import { refereeViolation, runSimulations } from "./simulation.js";

function randomRules(rnd: () => number): TableRules {
  const coin = () => rnd() < 0.5;
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
  const naturel = rnd() < 0.3;
  const order: ContractKind[] = Array.from({ length: 1 + Math.floor(rnd() * 20) }, () => pick([...PENALTY_KINDS, "koz"] as const));
  return {
    ...CLASSIC_RULES,
    direction: pick(["ccw", "cw"] as const),
    selectionMode: naturel ? "naturel" : "secmeli",
    naturelOrder: coin() ? CLASSIC_RULES.naturelOrder : order,
    maxPerPenalty: pick([2, 3, 4]),
    firstSelector: pick(["twoOfDiamonds", "random", "manual"] as const),
    firstHandsPenaltyOnly: Math.floor(rnd() * 13),
    trumpMustRuff: coin(),
    trumpMustOvertake: coin(),
    overtakeScope: pick(["trumpLed", "anyTrump"] as const),
    noTrumpLeadUntilBroken: coin(),
    kingEndsGame: pick(["off", 10, 11, 13] as const),
    misdealIfWeakTrumpHand: coin(),
    penaltyMustOvertake: coin(),
    noHeartLeadUntilBroken: coin(),
    mustDiscardPenaltyWhenVoid: coin(),
    mustDropPenaltyWhenBeaten: coin(),
    endWhenPenaltiesGone: coin(),
    scores: coin() ? CLASSIC_RULES.scores : { ...CLASSIC_RULES.scores, kiz: -75, koz: 40, rifki: -300 },
  };
}

it("2.000 parti, her biri rastgele masa ayarlarıyla", () => {
  const stats = runSimulations((_i, rnd) => randomRules(rnd), 2000, 900000);
  expect(stats.games).toBe(2000);
  expect(stats.kings).toBeGreaterThan(0);
}, 60_000);

it("seçmeli düzen tıkanmaz: her firstHandsPenaltyOnly ve maxPerPenalty değerinde 20 el", () => {
  for (let n = 0; n <= 12; n++) {
    for (const max of [2, 3]) {
      const stats = runSimulations(() => ({ ...CLASSIC_RULES, firstHandsPenaltyOnly: n, maxPerPenalty: max }), 20, n * 100 + max, {
        requireZeroSum: max === 2,
      });
      expect(stats.hands).toBe(20 * 20);
    }
  }
}, 60_000);

it("hakem kural ihlallerini yakalar (kendi doğrulaması)", () => {
  const follow = playMany(rigged({ hands: ["S2", "S3 H4", "", ""], contract: "elAlmaz" }), "S2");
  expect(refereeViolation(follow, 1, "H4")).toBe("renk izlemedi");
  expect(refereeViolation(follow, 1, "S3")).toBeNull();
  expect(refereeViolation(follow, 1, "D9")).toBe("elde olmayan kart");

  const ruff = playMany(rigged({ hands: ["S2", "H4 D2 D3 D4 D5 D6 D7 D8 D9 D10 D11 D12 D13", "", ""], contract: "koz", trump: "H" }), "S2");
  expect(refereeViolation(ruff, 1, "D2")).toBe("koz atmadı");

  const lead = rigged({ hands: ["H2 S3", "", "", ""], contract: "koz", trump: "H" });
  expect(refereeViolation(lead, 0, "H2")).toBe("koz kırılmadan kozla açtı");

  const drop = playMany(rigged({ hands: ["S14", "S12 S3", "", ""], contract: "kiz" }), "S14");
  expect(refereeViolation(drop, 1, "S3")).toBe("ceza kartını tuttu");

  const discard = playMany(rigged({ hands: ["S14", "H2 D2 D3 D4 D5 D6 D7 D8 D9 D10 D11 D12 D13", "", ""], contract: "kupa" }), "S14");
  expect(refereeViolation(discard, 1, "D2")).toBe("ceza kartını atmadı");
});
