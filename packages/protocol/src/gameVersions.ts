/** Üretildi: `node scripts/oyun-surumu.mjs` (elle değiştirme). Oyunların kural sürümü; bkz. betik. */
import type { GameKind } from "./lobby.js";

export const GAME_VERSIONS: Readonly<Record<GameKind, string>> = {
  king: "9f0fdc9d",
  okey: "8553c1fc",
  yuzBir: "190c0a04",
  batak: "aaad9a41",
  tavla: "ed93f597",
  pisti: "9e90466a",
  pisYedili: "e67fd6f2",
  papazKimde: "02284069",
  ucBesSekiz: "7e17e1e2",
  turnuvaTavla: "ed93f597",
  kizTavlasi: "cee76a3b",
  perisan: "9b4ba3e4",
  dama: "48cedeed",
  satranc: "d9f1fd66",
  domino: "442447a6",
  kastet: "43c63aea",
  kelimeDizme: "e9368a34",
  kelimeYarisi: "d10e47c4",
  ucluBatak: "7de9b8a6",
  wordRace: "3206951f",
};
