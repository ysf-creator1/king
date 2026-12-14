import type { Card } from "./cards.js";

export type Seat = 0 | 1 | 2 | 3;

/**
 * Bir oyuncunun gördüğü masa. Motor bunu `viewFor(state, seat)` ile üretir.
 * M1'de genişletilecek: kontrat, yerdeki kartlar, el geçmişi, puanlar, kalan kart sayıları...
 * Başka oyuncunun eline ait kart burada ASLA bulunmaz.
 */
export interface PlayerView {
  readonly seat: Seat;
  readonly hand: readonly Card[];
}
