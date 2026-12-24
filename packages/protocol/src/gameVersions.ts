/** Üretildi: `node scripts/oyun-surumu.mjs` (elle değiştirme). Oyunların kural sürümü; bkz. betik. */
import type { GameKind } from "./lobby.js";

export const GAME_VERSIONS: Readonly<Record<GameKind, string>> = {
  king: "9f0fdc9d",
  okey: "dfd66d9d",
  yuzBir: "9c778ac5",
  batak: "12d14352",
  tavla: "438a5bbe",
  pisti: "f3cffee0",
  pisYedili: "26d8f1dd",
  papazKimde: "71cbe5ff",
  ucBesSekiz: "4b47e689",
  turnuvaTavla: "438a5bbe",
  kizTavlasi: "b16520a1",
  perisan: "474ac140",
  dama: "7e10319a",
  satranc: "a7480ea5",
  domino: "3df02712",
  kastet: "8b37c2f3",
  kelimeDizme: "cfa0b850",
  kelimeYarisi: "2e125944",
};
