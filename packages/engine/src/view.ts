/**
 * Yapay zekâ ve oyuncu arayüzü için herkese açık API.
 *
 * Bu dosya yalnız bir oyuncunun görebileceği bilgiyi tanımlar. `GameState`, rastgelelik
 * durumu ve başka oyuncuların ellerine erişen hiçbir şeyi buradan dışa aktarma:
 * `packages/ai` yalnız bu giriş noktasını import edebilir (bkz. eslint.config.js).
 */
export * from "./cards.js";
export * from "./rules.js";
export * from "./types.js";
export { isPenaltyCard, handTotal, handUnits, unitsTaken, scoreHand, PENALTY_CARD_COUNT, DROP_WHEN_BEATEN_KINDS } from "./contracts.js";
export { legalPlays, trickWinner, type PlayContext } from "./play.js";
export { contractOptions, selectionRights, penaltyCounts, type SelectionRights } from "./selection.js";
export {
  isWeakTrumpHand,
  legalCardsFromView,
  legalContractsFromView,
  penaltyCardsByWinner,
  type PlayerView,
} from "./playerView.js";
