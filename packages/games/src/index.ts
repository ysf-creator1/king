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

import { okeyGame } from "./okey/game.js";
import { batakGame } from "./batak/game.js";
import { tavlaGame } from "./tavla/game.js";
import { yuzBirGame } from "./yuzbir/game.js";

/** Oyun kimliği (menüdeki `GameId` ile aynı) → modül. King burada değil: kendi motoru var. */
export const GAME_MODULES = {
  okey: okeyGame,
  yuzBir: yuzBirGame,
  batak: batakGame,
  tavla: tavlaGame,
} as const;

export type ModuleId = keyof typeof GAME_MODULES;
export const MODULE_IDS = Object.keys(GAME_MODULES) as ModuleId[];
