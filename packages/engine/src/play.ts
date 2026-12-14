/**
 * El oynanışı: yasal kartlar ve eli kimin aldığı (docs/KURALLAR.md §4–§6).
 * Yalnız oyuncunun görebildiği bilgiyle çalışır; yapay zekâ ve Koç da kullanır.
 */
import { rankOf, suitOf, type CardId, type Suit } from "./cards.js";
import { DROP_WHEN_BEATEN_KINDS, isPenaltyCard } from "./contracts.js";
import type { ContractKind, TableRules } from "./rules.js";
import type { Seat, TrickPlay } from "./types.js";

export interface PlayContext {
  readonly contract: ContractKind;
  /** Koz rengi; ceza oyunlarında `null`. */
  readonly trump: Suit | null;
  readonly rules: TableRules;
  /** Yerdeki kartlar, atılış sırasıyla. Boşsa oyuncu eli açıyor. */
  readonly trick: readonly TrickPlay[];
  /** Bu elde daha önce bir ele koz atıldı mı. */
  readonly trumpBroken: boolean;
  /** Bu elde daha önce bir ele kupa atıldı mı. */
  readonly heartsBroken: boolean;
}

/** Yerdeki kartlardan verilen renkteki en büyük değer; yoksa 0. */
function highestOfSuit(trick: readonly TrickPlay[], suit: Suit): number {
  let best = 0;
  for (const p of trick) {
    if (suitOf(p.card) === suit) best = Math.max(best, rankOf(p.card));
  }
  return best;
}

/** Elde yalnız bu kartlar kaldıysa ya da kısıtlanan renk dışında kart yoksa bütün el. */
function orAll(subset: CardId[], hand: readonly CardId[]): CardId[] {
  return subset.length > 0 ? subset : [...hand];
}

/** Verilen eldeki yasal kartlar, elin sırasını koruyarak. */
export function legalPlays(hand: readonly CardId[], ctx: PlayContext): CardId[] {
  const { rules, contract, trump, trick } = ctx;
  if (hand.length === 0) return [];

  // El açma
  const first = trick[0];
  if (first === undefined) {
    let blocked: Suit | null = null;
    if (contract === "koz" && rules.noTrumpLeadUntilBroken && !ctx.trumpBroken) blocked = trump;
    if ((contract === "kupa" || contract === "rifki") && rules.noHeartLeadUntilBroken && !ctx.heartsBroken) blocked = "H";
    if (blocked === null) return [...hand];
    return orAll(
      hand.filter((c) => suitOf(c) !== blocked),
      hand,
    );
  }

  const led = suitOf(first.card);
  const follow = hand.filter((c) => suitOf(c) === led);

  if (contract === "koz" && trump !== null) {
    const highestTrump = highestOfSuit(trick, trump);
    if (follow.length > 0) {
      // Kozla açılan elde yükseltme her iki kapsamda da geçerli.
      if (led === trump && rules.trumpMustOvertake) {
        return orAll(
          follow.filter((c) => rankOf(c) > highestTrump),
          follow,
        );
      }
      return follow;
    }
    const trumps = hand.filter((c) => suitOf(c) === trump);
    if (trumps.length === 0) return [...hand];
    let trumpOptions = trumps;
    if (rules.trumpMustOvertake && rules.overtakeScope === "anyTrump") {
      trumpOptions = orAll(
        trumps.filter((c) => rankOf(c) > highestTrump),
        trumps,
      );
    }
    if (rules.trumpMustRuff) return trumpOptions;
    // Koz atmak zorunlu değil; ama koz atılırsa yükseltme kuralı geçerli (anyTrump).
    return hand.filter((c) => suitOf(c) !== trump || trumpOptions.includes(c));
  }

  // Ceza oyunları
  if (follow.length > 0) {
    const highestLed = highestOfSuit(trick, led);
    if (rules.mustDropPenaltyWhenBeaten && DROP_WHEN_BEATEN_KINDS.includes(contract)) {
      const drop = follow.filter((c) => isPenaltyCard(contract, c) && rankOf(c) < highestLed);
      // Ceza kartı tutulamaz kuralı, büyük atma zorunluluğundan önce gelir.
      if (drop.length > 0) return drop;
    }
    if (rules.penaltyMustOvertake) {
      return orAll(
        follow.filter((c) => rankOf(c) > highestLed),
        follow,
      );
    }
    return follow;
  }
  if (rules.mustDiscardPenaltyWhenVoid) {
    return orAll(
      hand.filter((c) => isPenaltyCard(contract, c)),
      hand,
    );
  }
  return [...hand];
}

/** Eli alan oyuncu: koz atıldıysa en büyük koz, yoksa açılan rengin en büyük kartı. */
export function trickWinner(trick: readonly TrickPlay[], trump: Suit | null): Seat {
  const first = trick[0];
  if (first === undefined) throw new Error("Boş el");
  const led = suitOf(first.card);
  let best = first;
  let bestTrump = trump !== null && suitOf(first.card) === trump;
  for (const p of trick.slice(1)) {
    const s = suitOf(p.card);
    const isTrump = trump !== null && s === trump;
    if (isTrump && !bestTrump) {
      best = p;
      bestTrump = true;
    } else if ((isTrump && bestTrump) || (!bestTrump && s === led)) {
      if (rankOf(p.card) > rankOf(best.card)) best = p;
    }
  }
  return best.seat;
}
