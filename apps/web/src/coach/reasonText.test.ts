import type { Reason } from "@king/ai";
import { describe, expect, it } from "vitest";
import { accusativeSuffix, fill, longReason, shortReason, shortSummary, toPlain } from "./reasonText";

const names = ["Sen", "Ayşe", "Mert", "Zeynep"];

/** Her gerekçe kodundan bir örnek (yeni kod eklenince buraya da eklenmeli; tip denetimi zorlar). */
const SAMPLES: { [K in Reason["code"]]: Extract<Reason, { code: K }> } = {
  FORCED: { code: "FORCED", card: "S2" },
  WONT_WIN_TRICK: { code: "WONT_WIN_TRICK", card: "S10", highest: "S12" },
  WINS_TRICK: { code: "WINS_TRICK", card: "S14" },
  MAY_WIN_TRICK: { code: "MAY_WIN_TRICK", card: "S13", chance: 40 },
  TAKES_PENALTY: { code: "TAKES_PENALTY", card: "S14", count: 2, contract: "kupa" },
  NEXT_PLAYER_MAY_DUMP: { code: "NEXT_PLAYER_MAY_DUMP", seat: 1, suit: "S", contract: "kupa", known: false, forced: true },
  SHED_HIGH_CARD: { code: "SHED_HIGH_CARD", card: "S10" },
  KEEPS_HIGH_CARD: { code: "KEEPS_HIGH_CARD", card: "S7", kept: "S10" },
  WASTES_LOW_CARD: { code: "WASTES_LOW_CARD", card: "S2" },
  DUMPS_PENALTY: { code: "DUMPS_PENALTY", card: "H12" },
  DISCARDS: { code: "DISCARDS", card: "D3" },
  RUFFS: { code: "RUFFS", card: "H5" },
  DRAWS_TRUMPS: { code: "DRAWS_TRUMPS", card: "S14" },
  LEAD_SAFE: { code: "LEAD_SAFE", card: "S2", chance: 3 },
  LEAD_WINS: { code: "LEAD_WINS", card: "S14", chance: 95 },
  PLAYER_VOID: { code: "PLAYER_VOID", seat: 3, suit: "C", card: "D2", trickIndex: 0, why: "didNotFollow" },
  TRUMP_STRONG: { code: "TRUMP_STRONG", suit: "S", length: 6, honors: ["S14", "S13", "S12"] },
  LOW_PENALTY: { code: "LOW_PENALTY", contract: "kiz", expected: -25 },
};

describe("koç metinleri", () => {
  it.each(Object.values(SAMPLES))("$code: uzun ve kısa metin dolu, yer tutucu kalmaz", (reason) => {
    for (const text of [toPlain(longReason(reason, names)), toPlain(shortReason(reason, names))]) {
      expect(text.trim()).not.toBe("");
      expect(text).not.toMatch(/[{}]/);
      expect(text).not.toContain("undefined");
    }
  });

  it("tasarımdaki cümleler (05)", () => {
    expect(toPlain(longReason(SAMPLES.WONT_WIN_TRICK, names))).toBe("Yerde Maça Kız var, Maça 10 bu eli almaz.");
    expect(toPlain(longReason(SAMPLES.NEXT_PLAYER_MAY_DUMP, names))).toBe(
      "Ayşe senden sonra oynuyor. Maçası yoksa kupa atmak zorunda; eli alan yer.",
    );
    expect(toPlain(longReason(SAMPLES.SHED_HIGH_CARD, names))).toBe("Büyük maçanı şimdi eritmek, ileride zorla el alma riskini azaltır.");
    expect(toPlain(shortSummary([SAMPLES.WONT_WIN_TRICK, SAMPLES.SHED_HIGH_CARD], names))).toBe("Eli almaz, büyük maçan elden çıkar");
    expect(toPlain(shortSummary([SAMPLES.WASTES_LOW_CARD], names))).toBe("En küçük kaçış kartını boşa harcarsın");
    expect(toPlain(longReason(SAMPLES.PLAYER_VOID, names))).toBe("Zeynep: Sinek yok. 1. turda Sinek yerine Karo 2 attı.");
  });

  it("kartlar ve renkler ayrı parça olur (simgeyle gösterilir)", () => {
    expect(fill("Yerde {highest} var", { highest: { card: "S12" } })).toEqual(["Yerde ", { card: "S12" }, " var"]);
    expect(fill("{suit} {n} kart", { suit: { suit: "H" }, n: 6 })).toEqual([{ suit: "H" }, " 6 kart"]);
  });

  it("koz önerisi büyük kartları sayar", () => {
    expect(toPlain(longReason(SAMPLES.TRUMP_STRONG, names))).toBe("Elin kozda güçlü: Maça 6 kart, A K Q.");
  });

  it("'… oyna' için belirtme hâli eki değerin okunuşuna uyar", () => {
    expect(accusativeSuffix("S10")).toBe("'u");
    expect(accusativeSuffix("H13")).toBe("'ı");
    expect(accusativeSuffix("D7")).toBe("'yi");
    expect(accusativeSuffix("C3")).toBe("'ü");
  });
});
