import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast";
import { color, cssVariables, type ColorToken } from "./tokens";

/** Metin/zemin çiftleri: kabul ölçütü kontrast ≥ 4.5:1 (docs/SPEC.md §8). */
const textPairs: [fg: ColorToken, bg: ColorToken][] = [
  ["text", "felt"],
  ["text", "panel"],
  ["textMuted", "felt"],
  ["textMuted", "panel"],
  ["textOnCream", "cream"],
  ["textOnCreamMuted", "cream"],
  ["onAccent", "accent"],
  ["suitRed", "cardFace"],
  ["suitBlack", "cardFace"],
  ["suitRedOnDark", "felt"],
  ["positive", "felt"],
  ["negative", "felt"],
  ["positive", "panel"],
  ["negative", "panel"],
  ["positiveOnCream", "cream"],
  ["negativeOnCream", "cream"],
  // M2: alt paneller (feltDeep), altın vurgu metinleri, "Oyunu bırak" düğmesi
  ["text", "feltDeep"],
  ["textMuted", "feltDeep"],
  ["positive", "feltDeep"],
  ["negative", "feltDeep"],
  ["accent", "feltDeep"],
  ["accent", "felt"],
  ["cardFace", "negativeOnCream"],
  // M4: koç paneli (krem), kart takibi
  ["warningOnCream", "cream"],
  ["suitRed", "cream"],
  ["trackerPlayedText", "trackerPlayed"],
];

describe("tasarım belirteçleri", () => {
  it.each(textPairs)("%s / %s kontrastı ≥ 4.5", (fg, bg) => {
    expect(contrastRatio(color[fg], color[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it("CSS değişkenleri üretir", () => {
    const vars = cssVariables();
    expect(vars["--color-felt"]).toBe("#0E3B2E");
    expect(vars["--color-text-on-cream-muted"]).toBe("#5B5B52");
    expect(vars["--radius-card"]).toBe("9px");
  });
});
