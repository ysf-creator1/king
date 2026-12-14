/**
 * Yapay zekâ ve oyuncu arayüzü için herkese açık API.
 *
 * Bu dosya yalnız bir oyuncunun görebileceği bilgiyi tanımlar. `GameState` ve
 * başka oyuncuların ellerine erişen hiçbir şeyi buradan dışa aktarma:
 * `packages/ai` yalnız bu giriş noktasını import edebilir (bkz. eslint.config.js).
 */
export * from "./cards.js";
export type { PlayerView, Seat } from "./playerView.js";
