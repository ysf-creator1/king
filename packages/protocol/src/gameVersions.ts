/** Üretildi: `node scripts/oyun-surumu.mjs` (elle değiştirme). Oyunların kural sürümü; bkz. betik. */
import type { GameKind } from "./lobby.js";

export const GAME_VERSIONS: Readonly<Record<GameKind, string>> = {
  king: "9f0fdc9d",
  okey: "1a45a88b",
  yuzBir: "97c94c81",
  batak: "87ca439f",
  tavla: "40cb49a9",
  pisti: "b1e27bfd",
  pisYedili: "c3eb4246",
  papazKimde: "cca72e39",
  ucBesSekiz: "760aa5b0",
  turnuvaTavla: "40cb49a9",
  kizTavlasi: "b4e41f38",
  perisan: "7fb6f9d9",
};
