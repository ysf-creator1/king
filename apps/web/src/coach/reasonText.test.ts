import type { Reason } from "@king/ai";
import { describe, expect, it } from "vitest";
import { accusativeSuffix, fill, longReason, shortReason, shortSummary, toPlain } from "./reasonText";

const names = ["Sen", "Ayşe", "Mert", "Zeynep"];

/** Her gerekçe kodundan bir örnek (yeni kod eklenince buraya da eklenmeli; tip denetimi zorlar). */
const SAMPLES: { [K in Reason["code"]]: Extract<Reason, { code: K }> } = {
  FORCED: { code: "FORCED", card: "S2" },
  ALL_EQUIVALENT: { code: "ALL_EQUIVALENT", card: "S5" },
  WONT_WIN_TRICK: { code: "WONT_WIN_TRICK", card: "S10", highest: "S12" },
  OVERTAKEN: { code: "OVERTAKEN", card: "S11", chance: 1 },
  WINS_TRICK: { code: "WINS_TRICK", card: "S14", certain: true, chance: 100 },
  MAY_WIN_TRICK: { code: "MAY_WIN_TRICK", card: "S13", chance: 40 },
  TAKES_PENALTY: { code: "TAKES_PENALTY", card: "S14", count: 2, contract: "kupa", own: false },
  PENALTY_RISK: { code: "PENALTY_RISK", card: "S9", chance: 12, contract: "kiz" },
  NEXT_PLAYER_MAY_DUMP: { code: "NEXT_PLAYER_MAY_DUMP", seat: 1, suit: "S", contract: "kupa", known: false, forced: true, chance: 15 },
  DUMP_AVOIDED: { code: "DUMP_AVOIDED", seat: 1, suit: "S", contract: "rifki", known: false, forced: true },
  CLEAN_TRICK: { code: "CLEAN_TRICK", contract: "kiz", chance: 0, lead: false },
  SHED_HIGH_CARD: { code: "SHED_HIGH_CARD", card: "S10" },
  KEEPS_LOW_CARDS: { code: "KEEPS_LOW_CARDS", card: "S9" },
  KEEPS_HIGH_CARD: { code: "KEEPS_HIGH_CARD", card: "S7", kept: "S10", keptPenalty: false },
  WASTES_LOW_CARD: { code: "WASTES_LOW_CARD", card: "S2" },
  SAVES_HIGH_CARD: { code: "SAVES_HIGH_CARD", card: "D2" },
  WASTES_HIGH_CARD: { code: "WASTES_HIGH_CARD", card: "D13", lower: "D2" },
  CHEAPEST_WIN: { code: "CHEAPEST_WIN", card: "H9" },
  OVERKILL: { code: "OVERKILL", card: "H14", lower: "H9" },
  DUMPS_PENALTY: { code: "DUMPS_PENALTY", card: "H12" },
  DISCARDS: { code: "DISCARDS", card: "D3" },
  RUFFS: { code: "RUFFS", card: "H5" },
  DRAWS_TRUMPS: { code: "DRAWS_TRUMPS", card: "S14" },
  LEAD_SAFE: { code: "LEAD_SAFE", card: "S2", chance: 3 },
  LEAD_WINS: { code: "LEAD_WINS", card: "S14", chance: 95 },
  WINS_LATER_ANYWAY: { code: "WINS_LATER_ANYWAY", card: "C12", instead: "C3", contract: "kiz", chance: 92, later: -160, now: -100 },
  KEEPS_WINNER: { code: "KEEPS_WINNER", card: "S6", chance: 100 },
  AIM_TIEBREAK: { code: "AIM_TIEBREAK", contract: "erkek", alt: "D11" },
  EXPECTED: { code: "EXPECTED", contract: "kiz", expected: -40, alt: "S9", altExpected: -43, close: true },
  PLAYER_VOID: { code: "PLAYER_VOID", seat: 3, suit: "C", card: "D2", trickIndex: 0, why: "didNotFollow" },
  TRUMP_STRONG: { code: "TRUMP_STRONG", suit: "S", length: 6, honors: ["S14", "S13", "S12"] },
  CONTRACT_VALUE: { code: "CONTRACT_VALUE", contract: "kiz", trump: null, expected: -25, fair: -100 },
  CLOSE_CONTRACT: { code: "CLOSE_CONTRACT", contract: "koz", trump: "S" },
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
      "Ayşe senden sonra oynuyor. Maçası yoksa kupa atmak zorunda; eli alan yer. Bu kartla cezayı yeme olasılığın %15.",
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
    expect(toPlain(longReason(SAMPLES.TRUMP_STRONG, names))).toBe("Koz için en iyi rengin Maça: 6 kart, A K Q.");
  });

  it("değişkenli gerekçeler doğru cümleyi seçer", () => {
    const plain = (r: Reason) => toPlain(longReason(r, names));
    const short = (r: Reason) => toPlain(shortReason(r, names));
    expect(plain({ ...SAMPLES.WINS_TRICK, certain: false, chance: 98 })).toBe("Maça As bu eli büyük olasılıkla alır (%98).");
    expect(short(SAMPLES.WINS_TRICK)).toBe("eli kesin alırsın");
    expect(plain({ ...SAMPLES.TAKES_PENALTY, own: true, count: 1, card: "S12", contract: "kiz" })).toBe("Eli alırsan kendi Maça Kız kartını yersin.");
    expect(plain({ ...SAMPLES.TAKES_PENALTY, own: true, count: 2, card: "S13", contract: "erkek" })).toBe(
      "Eli alırsan kendi Maça Papaz kartınla birlikte 2 erkek yersin.",
    );
    expect(plain(SAMPLES.DUMP_AVOIDED)).toBe("Bu kart eli almıyor: Ayşe Rıfkı'yı atsa bile sana gelmez.");
    expect(short(SAMPLES.DUMP_AVOIDED)).toBe("Ayşe Rıfkı'yı atsa da sana gelmez");
    expect(plain({ ...SAMPLES.CLEAN_TRICK, contract: "sonIki" })).toBe("Son iki el değil: bu eli almanın cezası yok.");
    expect(plain({ ...SAMPLES.CLEAN_TRICK, lead: true, chance: 2 })).toBe("Bu ele ceza gelmesi zor (%2): eli alsan da büyük olasılıkla puan kaybetmezsin.");
    expect(plain(SAMPLES.EXPECTED)).toBe(
      "Koçun hesabı: bu kartla elin sonuna kadar beklenen puanın −40; en yakın seçenek Maça 9 ile −43. Fark küçük; Maça 9 oynamak da iyi.",
    );
    expect(plain({ ...SAMPLES.EXPECTED, alt: null, altExpected: null })).toBe("Koçun hesabı: bu kartla elin sonuna kadar beklenen puanın −40.");
    expect(short({ ...SAMPLES.EXPECTED, contract: "koz", alt: null, altExpected: null })).toBe("elin sonunda en çok el");
    expect(short(SAMPLES.EXPECTED)).toBe("hesaba göre en iyisi: −40 (Maça 9 ile −43)");
    expect(plain({ ...SAMPLES.PLAYER_VOID, why: "counted", card: null, trickIndex: -1 })).toBe("Zeynep: Sinek yok (oynanan kartlardan anlaşılıyor).");
    expect(plain({ ...SAMPLES.WASTES_HIGH_CARD, lower: null })).toBe("Karo Papaz ileride el alabilirdi; şimdi atınca boşa gider.");
    expect(plain({ ...SAMPLES.KEEPS_HIGH_CARD, keptPenalty: true })).toBe("Maça 10 elinde kalır; ileride onu sen yiyebilirsin.");
    expect(plain(SAMPLES.CONTRACT_VALUE)).toBe("Kız Almaz seçersen bu kartlarla beklenen puanın −25; ortalama kartlarla −100.");
    expect(plain(SAMPLES.CLOSE_CONTRACT)).toBe("Yakın seçenek: Koz · Maça; fark küçük.");
  });

  it("sezgiye ters önerinin nedeni: kart nasılsa el alacak, koz sonra da alır, eşitlikte amaç", () => {
    const plain = (r: Reason) => toPlain(longReason(r, names));
    const short = (r: Reason) => toPlain(shortReason(r, names));
    expect(plain(SAMPLES.WINS_LATER_ANYWAY)).toBe(
      "Sinek Kız elinde kalırsa sonraki ellerde %92 olasılıkla bir el alır; o elde ortalama 160 puan ceza yersin. Şimdi oynarsan beklenen ceza 100 puan.",
    );
    expect(short(SAMPLES.WINS_LATER_ANYWAY)).toBe("Sinek Kız sonra daha pahalıya el alır");
    const clean = { ...SAMPLES.WINS_LATER_ANYWAY, card: "C13", contract: "rifki", later: -96, now: 0 } as const;
    expect(plain(clean)).toBe(
      "Sinek Papaz elinde kalırsa sonraki ellerde %92 olasılıkla bir el alır; o elde ortalama 96 puan ceza yersin. Şimdi alırsan ceza yok.",
    );
    expect(short(clean)).toBe("Sinek Papaz şimdi cezasız gider");
    const exit = { ...SAMPLES.WINS_LATER_ANYWAY, card: "D13", contract: "elAlmaz", chance: 99, later: -50, now: -50 } as const;
    expect(plain(exit)).toBe(
      "Karo Papaz nasılsa bir el alacak: Sinek 3 oynasan da sonraki ellerde %99 olasılıkla el alır. Şimdi alırsan Sinek 3 kaçış kartı olarak elinde kalır.",
    );
    expect(short(exit)).toBe("Karo Papaz nasılsa el alacak");
    expect(plain(SAMPLES.KEEPS_WINNER)).toBe("Maça 6 elinde kalsa da sonra %100 olasılıkla el alır; onu şimdi harcamana gerek yok.");
    expect(toPlain(shortSummary([SAMPLES.KEEPS_WINNER], names))).toBe("Maça 6 sonra da el alır");
    expect(plain(SAMPLES.AIM_TIEBREAK)).toBe("Fark hesabın hata payı içinde: ikisi aynı derecede iyi. Bu elde ceza yeme riski taşımayan kart daha güvenli.");
    expect(plain({ ...SAMPLES.AIM_TIEBREAK, contract: "elAlmaz" })).toBe("Fark hesabın hata payı içinde: ikisi aynı derecede iyi. Eli almayan kart daha güvenli.");
    expect(plain({ ...SAMPLES.AIM_TIEBREAK, contract: "sonIki" })).toBe("Fark hesabın hata payı içinde: ikisi aynı derecede iyi. Eli almayan kart daha güvenli.");
    expect(plain({ ...SAMPLES.AIM_TIEBREAK, contract: "koz" })).toBe("Fark hesabın hata payı içinde: ikisi aynı derecede iyi. Kozda eli almak daha sağlam.");
    expect(short(SAMPLES.AIM_TIEBREAK)).toBe("eşit seçeneklerden cezasız olan");
    expect(short({ ...SAMPLES.AIM_TIEBREAK, contract: "elAlmaz" })).toBe("eşit seçeneklerden eli almayan");
    expect(short({ ...SAMPLES.AIM_TIEBREAK, contract: "koz" })).toBe("eşit seçeneklerden eli alan");
  });

  it("eski kayıttaki bilinmeyen kod çökertmez ve atlanır", () => {
    const old = { code: "LOW_PENALTY", contract: "kiz", expected: -25 } as unknown as Reason;
    expect(longReason(old, names)).toEqual([]);
    expect(toPlain(shortSummary([old, SAMPLES.WONT_WIN_TRICK], names))).toBe("Eli almaz");
  });

  it("'… oyna' için belirtme hâli eki değerin okunuşuna uyar", () => {
    expect(accusativeSuffix("S10")).toBe("'u");
    expect(accusativeSuffix("H13")).toBe("'ı");
    expect(accusativeSuffix("D7")).toBe("'yi");
    expect(accusativeSuffix("C3")).toBe("'ü");
  });
});
