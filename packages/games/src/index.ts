export * from "./core.js";
export * from "./tiles/tiles.js";
export * from "./tiles/solver.js";
export * from "./tiles/rack.js";
export * from "./okey/view.js";
export { okeyGame, type OkeyState } from "./okey/game.js";

import { okeyGame } from "./okey/game.js";

/** Oyun kimliği (menüdeki `GameId` ile aynı) → modül. King burada değil: kendi motoru var. */
export const GAME_MODULES = {
  okey: okeyGame,
} as const;

export type ModuleId = keyof typeof GAME_MODULES;
export const MODULE_IDS = Object.keys(GAME_MODULES) as ModuleId[];
