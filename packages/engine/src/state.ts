import type { Card } from "./cards.js";
import type { Seat } from "./playerView.js";

/**
 * Tam oyun durumu: bütün eller dahil. Yalnız motor ve (M7'de) oyun sunucusu tutar.
 * Yapay zekâ ve istemci arayüzü bunu görmez; onlara `PlayerView` verilir.
 * M1'de genişletilecek.
 */
export interface GameState {
  readonly hands: Readonly<Record<Seat, readonly Card[]>>;
}
