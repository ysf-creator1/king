import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast";
import { DECK_IDS, DECKS } from "./decks";
import { color, cssVariables, shareThemes, type ColorToken } from "./tokens";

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
  // Oyunhane: bölüm kartları ve oyun simgeleri.
  ["text", "sectionCards"],
  ["text", "sectionTiles"],
  ["text", "sectionBoard"],
  ["text", "sectionWords"],
  ["textOnSection", "sectionCards"],
  ["textOnSection", "sectionTiles"],
  ["textOnSection", "sectionBoard"],
  ["textOnSection", "sectionWords"],
  ["tileBlue", "cream"],
  // M5: Hesaplayıcı "Sil" düğmesi.
  ["onAccent", "negative"],
  // Sıra rengi ("Sıra sende", süre) ve 101'in "Aç" düğmesi.
  ["onAccent", "turn"],
  ["turn", "felt"],
  ["onAccent", "ready"],
  ["ready", "felt"],
];

/** Büyük ve kalın yazı (≥ 18 px kalın): ölçüt 3:1 (WCAG 1.4.3). Okey taşının rakamı. */
const largeTextPairs: [fg: ColorToken, bg: ColorToken][] = [["tileYellow", "cream"]];

describe("tasarım belirteçleri", () => {
  it.each(textPairs)("%s / %s kontrastı ≥ 4.5", (fg, bg) => {
    expect(contrastRatio(color[fg], color[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(largeTextPairs)("büyük yazı %s / %s kontrastı ≥ 3", (fg, bg) => {
    expect(contrastRatio(color[fg], color[bg])).toBeGreaterThanOrEqual(3);
  });

  const sharePairs = Object.entries(shareThemes).flatMap(([name, t]) =>
    (
      [
        ["fg", "bg"],
        ["muted", "bg"],
        ["fg", "panel"],
        ["muted", "panel"],
        ["positive", "panel"],
        ["negative", "panel"],
        ["onAccent", "accent"],
      ] as const
    ).map(([fg, bg]) => [name, fg, bg, t[fg], t[bg]] as const),
  );

  // M6: her destede kart rengi yüz zeminine karşı.
  const deckPairs = DECK_IDS.flatMap((id) => [
    [id, "red", DECKS[id].red, DECKS[id].faceSolid],
    [id, "black", DECKS[id].black, DECKS[id].faceSolid],
  ]);

  it.each(deckPairs)("deste %s: %s kart rengi kontrastı ≥ 4.5", (_id, _which, fg, bg) => {
    expect(contrastRatio(fg!, bg!)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(sharePairs)("paylaşım görseli %s: %s / %s kontrastı ≥ 4.5", (_name, _fg, _bg, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("CSS değişkenleri üretir", () => {
    const vars = cssVariables();
    expect(vars["--color-felt"]).toBe("#0E3B2E");
    expect(vars["--color-text-on-cream-muted"]).toBe("#5B5B52");
    expect(vars["--radius-card"]).toBe("9px");
  });
});
