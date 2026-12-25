/** Üretildi: `node scripts/oyun-surumu.mjs` (elle değiştirme). Oyunların kural sürümü; bkz. betik. */
import type { GameKind } from "./lobby.js";

export const GAME_VERSIONS: Readonly<Record<GameKind, string>> = {
  king: "9f0fdc9d",
  okey: "53598eef",
  yuzBir: "cd940872",
  batak: "94c24a7b",
  tavla: "79c63f74",
  pisti: "179a39fb",
  pisYedili: "d3bcac2a",
  papazKimde: "4685a48b",
  ucBesSekiz: "d572b275",
  turnuvaTavla: "79c63f74",
  kizTavlasi: "f2c5dab3",
  perisan: "0886a732",
  dama: "78bf816b",
  satranc: "9e7470f2",
  domino: "875c6088",
  kastet: "7bbdf1be",
  kelimeDizme: "5129006e",
  kelimeYarisi: "82af45fb",
  ucluBatak: "1ad6c31a",
};
