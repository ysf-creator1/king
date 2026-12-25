export * from "./core.js";
export * from "./tiles/tiles.js";
export * from "./tiles/solver.js";
export * from "./tiles/rack.js";
export * from "./okey/view.js";
export { okeyGame, type OkeyState } from "./okey/game.js";
export * from "./yuzbir/view.js";
export { yuzBirGame, type YuzBirState } from "./yuzbir/game.js";
export * from "./cards/tricks.js";
export * from "./batak/view.js";
export { batakGame, type BatakState } from "./batak/game.js";
export * from "./tavla/view.js";
export { tavlaGame, turnuvaGame, type TurnuvaState, type TavlaState } from "./tavla/game.js";
export * from "./pisti/view.js";
export { pistiGame, type PistiState } from "./pisti/game.js";
export { PIS_YEDILI_FIELDS, canPlay, forgotTek, playable as pisYediliPlayable, penalty, parsePisYediliMove, type PisYediliMove, type PisYediliRules, type PisYediliView } from "./pisyedili/view.js";
export { pisYediliGame, type PisYediliState } from "./pisyedili/game.js";
export * from "./papaz/view.js";
export * from "./kiz/view.js";
export { kizGame, type KizState } from "./kiz/game.js";
export { HAND_SIZE as UC_BES_SEKIZ_HAND, TRICK_RULES as UC_BES_SEKIZ_TRICK_RULES, UC_BES_SEKIZ_FIELDS, exchangesFor, playableCards as ucBesSekizPlayable, returnFor, targetOf, type Exchange, type UcBesSekizMove, type UcBesSekizRules, type UcBesSekizView } from "./ucbessekiz/view.js";
export { ucBesSekizGame, type UcBesSekizState } from "./ucbessekiz/game.js";
export { papazGame, type PapazState } from "./papaz/game.js";
export * from "./perisan/view.js";
export { perisanGame, type PerisanState } from "./perisan/game.js";
export * from "./dama/view.js";
export { damaGame, type DamaState } from "./dama/game.js";
export * from "./satranc/view.js";
export { satrancGame, type SatrancState } from "./satranc/game.js";
export * from "./domino/view.js";
export { dominoGame, type DominoState } from "./domino/game.js";
export * from "./kastet/view.js";
export { arrangeKastet, kastetMeld, kastetPenalty, placeKastet } from "./kastet/arrange.js";
export { kastetGame, type KastetState } from "./kastet/game.js";
export { ALPHABET, isWord, upperTr, whenWords, wordOf, wordsReady } from "./words/dictionary.js";
export * from "./kelimedizme/view.js";
export { findPlacements, type Placement } from "./kelimedizme/ai.js";
export { kelimeDizmeGame, type KelimeDizmeState } from "./kelimedizme/game.js";
export * from "./kelimeyarisi/view.js";
export { kelimeYarisiGame, type KelimeYarisiState } from "./kelimeyarisi/game.js";
export * from "./uclubatak/view.js";
export { ucluBatakGame, type UcluBatakState } from "./uclubatak/game.js";
export * from "./wordrace/view.js";
export { wordRaceGame } from "./wordrace/game.js";
// yeni-oyun: dışa aktarım

import { okeyGame } from "./okey/game.js";
import { batakGame } from "./batak/game.js";
import { tavlaGame, turnuvaGame } from "./tavla/game.js";
import { pistiGame } from "./pisti/game.js";
import { pisYediliGame } from "./pisyedili/game.js";
import { papazGame } from "./papaz/game.js";
import { kizGame } from "./kiz/game.js";
import { ucBesSekizGame } from "./ucbessekiz/game.js";
import { yuzBirGame } from "./yuzbir/game.js";
import { perisanGame } from "./perisan/game.js";
import { damaGame } from "./dama/game.js";
import { satrancGame } from "./satranc/game.js";
import { dominoGame } from "./domino/game.js";
import { kastetGame } from "./kastet/game.js";
import { kelimeDizmeGame } from "./kelimedizme/game.js";
import { kelimeYarisiGame } from "./kelimeyarisi/game.js";
import { ucluBatakGame } from "./uclubatak/game.js";
import { wordRaceGame } from "./wordrace/game.js";
// yeni-oyun: içe aktarım

/** Oyun kimliği (menüdeki `GameId` ile aynı) → modül. King burada değil: kendi motoru var. */
export const GAME_MODULES = {
  okey: okeyGame,
  yuzBir: yuzBirGame,
  batak: batakGame,
  tavla: tavlaGame,
  pisti: pistiGame,
  pisYedili: pisYediliGame,
  papazKimde: papazGame,
  ucBesSekiz: ucBesSekizGame,
  turnuvaTavla: turnuvaGame,
  kizTavlasi: kizGame,
  perisan: perisanGame,
  dama: damaGame,
  satranc: satrancGame,
  domino: dominoGame,
  kastet: kastetGame,
  kelimeDizme: kelimeDizmeGame,
  kelimeYarisi: kelimeYarisiGame,
  ucluBatak: ucluBatakGame,
  wordRace: wordRaceGame,
  // yeni-oyun: modül
} as const;

export type ModuleId = keyof typeof GAME_MODULES;
export const MODULE_IDS = Object.keys(GAME_MODULES) as ModuleId[];
