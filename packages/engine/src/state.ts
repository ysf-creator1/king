import type { CardId, Suit } from "./cards.js";
import type { ContractKind, TableRules } from "./rules.js";
import type { CompletedTrick, HandRecord, PerSeat, Phase, Seat, Trick } from "./types.js";

/**
 * Tam oyun durumu: bütün eller ve rastgelelik durumu dahil. Yalnız motor ve (M7'de)
 * oyun sunucusu tutar. Yapay zekâ ve istemci arayüzü bunu görmez; onlara `PlayerView` verilir.
 * Düz JSON: "kaldığın yerden devam" için olduğu gibi kaydedilebilir.
 */
export interface GameState {
  readonly rules: TableRules;
  /** Rastgelelik durumu (bkz. rng.ts). Gizli. */
  readonly rng: number;
  readonly phase: Phase;
  /** 0'dan başlayan el (kontrat) sırası. */
  readonly handIndex: number;
  readonly totalHands: number;
  readonly selector: Seat;
  readonly hands: PerSeat<readonly CardId[]>;
  readonly contract: ContractKind | null;
  readonly trump: Suit | null;
  /** Sıradaki oyuncu (`play`) ya da seçen (`select`); diğer evrelerde `null`. */
  readonly turn: Seat | null;
  readonly currentTrick: Trick;
  /** Bu elde tamamlanmış eller (trick). */
  readonly tricks: readonly CompletedTrick[];
  readonly trumpBroken: boolean;
  readonly heartsBroken: boolean;
  readonly history: readonly HandRecord[];
  readonly totals: PerSeat<number>;
  /** "King yapma" ile partiyi bitiren oyuncu. */
  readonly kingBy: Seat | null;
}
