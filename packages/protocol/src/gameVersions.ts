/** Üretildi: `node scripts/oyun-surumu.mjs` (elle değiştirme). Oyunların kural sürümü; bkz. betik. */
import type { GameKind } from "./lobby.js";

export const GAME_VERSIONS: Readonly<Record<GameKind, string>> = {
  king: "9f0fdc9d",
  okey: "f462f6ce",
  yuzBir: "c99661f1",
  batak: "536d9d7e",
  tavla: "7e5e7ea0",
  pisti: "a8857f25",
  pisYedili: "835a8af1",
  papazKimde: "45c3ee90",
  ucBesSekiz: "fb5e7ea3",
  turnuvaTavla: "7e5e7ea0",
  kizTavlasi: "d495cf66",
  perisan: "df3b2b3c",
  dama: "e692e2f4",
  satranc: "e25663d3",
  domino: "094f57bc",
  kastet: "70cf0169",
  kelimeDizme: "c39fad4a",
  kelimeYarisi: "c538edb9",
};
