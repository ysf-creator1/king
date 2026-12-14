import { rankOf, type CardId, type Suit } from "./cards.js";
import { isPenaltyCard } from "./contracts.js";
import { legalPlays } from "./play.js";
import type { ContractKind, TableRules } from "./rules.js";
import { contractOptions } from "./selection.js";
import type { CompletedTrick, HandRecord, PerSeat, Phase, Seat, Trick } from "./types.js";

/**
 * Bir oyuncunun gördüğü masa (docs/AI.md §1). Motor bunu `viewFor(state, seat)` ile üretir.
 * Başka oyuncunun eline ait kart ve rastgelelik durumu burada ASLA bulunmaz.
 * Düz JSON: M7'de sunucudan istemciye gider.
 */
export interface PlayerView {
  readonly seat: Seat;
  readonly rules: TableRules;
  readonly phase: Phase;
  readonly handIndex: number;
  readonly totalHands: number;
  readonly selector: Seat;
  readonly contract: ContractKind | null;
  readonly trump: Suit | null;
  readonly turn: Seat | null;
  /** Kendi elin (renk ve değere göre sıralı). */
  readonly hand: readonly CardId[];
  /** Herkesin elinde kalan kart sayısı. */
  readonly handCounts: PerSeat<number>;
  /** Yerdeki kartlar. */
  readonly currentTrick: Trick;
  /** Bu elde tamamlanmış eller: kim açtı, kim ne attı, kim aldı. */
  readonly trickHistory: readonly CompletedTrick[];
  readonly trumpBroken: boolean;
  readonly heartsBroken: boolean;
  /** Bu elde alınan el sayıları. */
  readonly tricksTaken: PerSeat<number>;
  /** Bu elde alınan cezalı kartlar (açık oynanır). */
  readonly penaltyCardsTaken: PerSeat<readonly CardId[]>;
  /** Bu elin şu ana kadarki puanı. */
  readonly handScores: PerSeat<number>;
  readonly totals: PerSeat<number>;
  /** Bitmiş eller. */
  readonly history: readonly HandRecord[];
  readonly kingBy: Seat | null;
  /** Koz elinde zayıf el nedeniyle yeniden dağıtım isteyebilir mi. */
  readonly canRequestRedeal: boolean;
}

/** Koz elinde 10'dan büyük kartı olmayan el (KURALLAR §5, `misdealIfWeakTrumpHand`). */
export function isWeakTrumpHand(hand: readonly CardId[]): boolean {
  return hand.every((c) => rankOf(c) <= 10);
}

/** Görüşteki oyuncunun şu an atabileceği kartlar; sırası değilse boş. */
export function legalCardsFromView(view: PlayerView): CardId[] {
  if (view.phase !== "play" || view.turn !== view.seat || view.contract === null) return [];
  return legalPlays(view.hand, {
    contract: view.contract,
    trump: view.trump,
    rules: view.rules,
    trick: view.currentTrick.plays,
    trumpBroken: view.trumpBroken,
    heartsBroken: view.heartsBroken,
  });
}

/** Görüşteki oyuncunun seçebileceği kontratlar; seçme sırası onda değilse boş. */
export function legalContractsFromView(view: PlayerView): ContractKind[] {
  if (view.phase !== "select" || view.selector !== view.seat) return [];
  return contractOptions(view.rules, view.history, view.handIndex, view.seat);
}

/** Alınan cezalı kartlar, el geçmişinden. */
export function penaltyCardsByWinner(
  contract: ContractKind | null,
  tricks: readonly CompletedTrick[],
): PerSeat<readonly CardId[]> {
  const taken: CardId[][] = [[], [], [], []];
  if (contract !== null) {
    for (const t of tricks) {
      for (const p of t.plays) if (isPenaltyCard(contract, p.card)) taken[t.winner]!.push(p.card);
    }
  }
  return taken as unknown as PerSeat<readonly CardId[]>;
}
