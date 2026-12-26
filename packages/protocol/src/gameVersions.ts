/** Üretildi: `node scripts/oyun-surumu.mjs` (elle değiştirme). Oyunların kural sürümü; bkz. betik. */
import type { GameKind } from "./lobby.js";

export const GAME_VERSIONS: Readonly<Record<GameKind, string>> = {
  king: "9f0fdc9d",
  okey: "d75b29f8",
  yuzBir: "91b06810",
  batak: "a6ede920",
  tavla: "21865b93",
  pisti: "49c8eb82",
  pisYedili: "4aa14b0a",
  papazKimde: "586ad9ac",
  ucBesSekiz: "cc153b96",
  turnuvaTavla: "21865b93",
  kizTavlasi: "9cb045f9",
  perisan: "325a2620",
  dama: "e09c317b",
  satranc: "6e4f2777",
  domino: "2440183d",
  kastet: "256b5b0c",
  kelimeDizme: "220d215c",
  kelimeYarisi: "13a4f66b",
  ucluBatak: "a30ba0dc",
  wordRace: "f1674375",
};
