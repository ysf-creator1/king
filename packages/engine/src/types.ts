/**
 * Herkese açık oyun tipleri. Hepsi düz JSON: kayıt, yeniden oynatma ve (M7'de) ağ için.
 * Burada başka oyuncunun eline ait bilgi taşıyan bir tip yoktur.
 */
import type { CardId, Suit } from "./cards.js";
import type { ContractKind, Direction } from "./rules.js";

export type Seat = 0 | 1 | 2 | 3;
export const SEATS: readonly Seat[] = [0, 1, 2, 3];

/** Koltuk başına bir değer: `[0. koltuk, 1., 2., 3.]`. */
export type PerSeat<T> = readonly [T, T, T, T];

/** Oyun yönünde bir sonraki koltuk. */
export function nextSeat(seat: Seat, direction: Direction): Seat {
  return ((seat + (direction === "ccw" ? 1 : 3)) % 4) as Seat;
}

/**
 * - `select`: seçen oyuncu kontratı seçiyor (naturel düzende yalnız koz rengi).
 * - `play`: kartlar oynanıyor.
 * - `handComplete`: el bitti ve puanlandı; `nextHand` eylemi bekleniyor.
 * - `gameOver`: parti bitti.
 */
export type Phase = "select" | "play" | "handComplete" | "gameOver";

export interface TrickPlay {
  readonly seat: Seat;
  readonly card: CardId;
}

export interface Trick {
  readonly leader: Seat;
  readonly plays: readonly TrickPlay[];
}

export interface CompletedTrick extends Trick {
  readonly winner: Seat;
}

/** Bitmiş bir elin kaydı. */
export interface HandRecord {
  readonly handIndex: number;
  readonly selector: Seat;
  readonly contract: ContractKind;
  readonly trump: Suit | null;
  readonly scores: PerSeat<number>;
  /** Oynanan el (trick) sayısı. Cezalar erken biterse 13'ten az. */
  readonly tricksPlayed: number;
}

export type Action =
  | { readonly type: "selectContract"; readonly seat: Seat; readonly contract: ContractKind; readonly trump?: Suit | null }
  | { readonly type: "playCard"; readonly seat: Seat; readonly card: CardId }
  | { readonly type: "requestRedeal"; readonly seat: Seat }
  | { readonly type: "nextHand" };

/** Olaylar kart dağılımı içermez: herkese gönderilebilir. */
export type GameEvent =
  | { readonly type: "handDealt"; readonly handIndex: number; readonly selector: Seat }
  | { readonly type: "contractSelected"; readonly seat: Seat; readonly contract: ContractKind; readonly trump: Suit | null }
  | { readonly type: "redealRequested"; readonly seat: Seat }
  | { readonly type: "cardPlayed"; readonly seat: Seat; readonly card: CardId }
  | { readonly type: "trickWon"; readonly seat: Seat; readonly trickIndex: number; readonly plays: readonly TrickPlay[] }
  | {
      readonly type: "handScored";
      readonly handIndex: number;
      readonly contract: ContractKind;
      readonly scores: PerSeat<number>;
      readonly totals: PerSeat<number>;
      readonly early: boolean;
    }
  | { readonly type: "gameOver"; readonly totals: PerSeat<number>; readonly winners: readonly Seat[]; readonly kingBy: Seat | null };
