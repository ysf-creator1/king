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
export { tavlaGame, type TavlaState } from "./tavla/game.js";
export * from "./pisti/view.js";
export { pistiGame, type PistiState } from "./pisti/game.js";
export { PIS_YEDILI_FIELDS, canPlay, playable as pisYediliPlayable, penalty, parsePisYediliMove, type PisYediliMove, type PisYediliRules, type PisYediliView } from "./pisyedili/view.js";
export { pisYediliGame, type PisYediliState } from "./pisyedili/game.js";

import { okeyGame } from "./okey/game.js";
import { batakGame } from "./batak/game.js";
import { tavlaGame } from "./tavla/game.js";
import { pistiGame } from "./pisti/game.js";
import { pisYediliGame } from "./pisyedili/game.js";
import { yuzBirGame } from "./yuzbir/game.js";

/** Oyun kimliği (menüdeki `GameId` ile aynı) → modül. King burada değil: kendi motoru var. */
export const GAME_MODULES = {
  okey: okeyGame,
  yuzBir: yuzBirGame,
  batak: batakGame,
  tavla: tavlaGame,
  pisti: pistiGame,
  pisYedili: pisYediliGame,
} as const;

export type ModuleId = keyof typeof GAME_MODULES;
export const MODULE_IDS = Object.keys(GAME_MODULES) as ModuleId[];
