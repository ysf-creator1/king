/** KURALLAR §8: 10.000 rastgele tam parti (4 dosyaya bölünmüş, paralel koşar). Bu dosya: parça 3/4. */
import { expect, it } from "vitest";
import { CLASSIC_RULES } from "../src/index.js";
import { runSimulations } from "./simulation.js";

it("Klasik kurallarla 2.500 parti: kural ihlali yok, her el ve parti toplamı doğru, toplam her zaman 0", () => {
  const stats = runSimulations(() => CLASSIC_RULES, 2500, 300000, { requireZeroSum: true });
  expect(stats.games).toBe(2500);
  expect(stats.hands).toBe(2500 * 20);
  expect(stats.earlyEnds).toBeGreaterThan(0);
  expect(stats.redeals).toBeGreaterThan(0);
}, 60_000);
