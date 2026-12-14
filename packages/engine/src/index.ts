/** Tam motor API'si: oyun durumu dahil. Yapay zekâ bunu import edemez; `@king/engine/view` kullanır. */
export * from "./view.js";
export type { GameState } from "./state.js";
export {
  createGame,
  apply,
  legalContracts,
  legalCards,
  canRequestRedeal,
  viewFor,
  expectedTotal,
  EngineError,
  type ApplyResult,
  type CreateGameOptions,
  type EngineErrorCode,
} from "./game.js";
export { nextRandom, shuffle, createRandom } from "./rng.js";
