/**
 * Masada tepkiler: hazır çıkartma, emoji ve laf kimlikleri. Serbest yazı yoktur; ağdan yalnız bu
 * listedeki kimlik gider (küfür ya da hakaret gönderilemez). Görünüşleri ve metinleri istemcidedir.
 *
 * Kimlik eklenebilir, silinmez ya da anlamı değişmez: eski istemci bilmediği kimliği yok sayar.
 */
export const REACTION_IDS = [
  // Animasyonlu çıkartmalar
  "s-cay",
  "s-uyuma",
  "s-ates",
  "s-alkis",
  "s-tespih",
  "s-saat",
  "s-bomba",
  "s-kupa",
  "s-bayrak",
  "s-kaplumbaga",
  "s-ampul",
  "s-ders",
  // Emojiler
  "e-gul",
  "e-ter",
  "e-sok",
  "e-dusun",
  "e-rahat",
  "e-sus",
  "e-agla",
  "e-uyku",
  "e-alkis",
  "e-ok",
  "e-dua",
  "e-ates",
  "e-kalp",
  "e-parti",
  "e-cay",
  "e-kaplumbaga",
  // Hazır laflar
  "p-eline-saglik",
  "p-caylar",
  "p-iyi-oyun",
  "p-sans",
  "p-bir-el",
  "p-iyi-oyunlar",
  "p-benim",
  "p-atak",
  "p-usta",
  "p-form",
  "p-rovans",
  "p-bugun-benimle",
  "p-uyuma",
  "p-cay-soyle",
  "p-acemi",
  "p-kolay-gelsin",
  "p-hesapta-yok",
  "p-sabir",
  "p-gozluk",
  "p-yetis",
  "p-bekle-gor",
  "p-ezber",
] as const;

export type ReactionId = (typeof REACTION_IDS)[number];

const IDS: ReadonlySet<string> = new Set(REACTION_IDS);

export function isReactionId(v: unknown): v is ReactionId {
  return typeof v === "string" && IDS.has(v);
}
