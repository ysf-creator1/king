/** Kontrat seçim hakları (docs/KURALLAR.md §3). Herkese açık bilgiyle hesaplanır. */
import {
  PENALTIES_PER_PLAYER,
  PENALTY_KINDS,
  TRUMPS_PER_PLAYER,
  isPenalty,
  type ContractKind,
  type PenaltyKind,
  type TableRules,
} from "./rules.js";
import type { HandRecord, Seat } from "./types.js";

export interface SelectionRights {
  readonly penaltiesLeft: number;
  readonly trumpsLeft: number;
}

/** Oyuncunun kalan seçim hakları (`secmeli`). */
export function selectionRights(history: readonly HandRecord[], seat: Seat): SelectionRights {
  let penalties = 0;
  let trumps = 0;
  for (const h of history) {
    if (h.selector !== seat) continue;
    if (h.contract === "koz") trumps++;
    else penalties++;
  }
  return { penaltiesLeft: PENALTIES_PER_PLAYER - penalties, trumpsLeft: TRUMPS_PER_PLAYER - trumps };
}

/** Her ceza türünün bu partide kaç kez oynandığı. */
export function penaltyCounts(history: readonly HandRecord[]): Record<PenaltyKind, number> {
  const counts = Object.fromEntries(PENALTY_KINDS.map((k) => [k, 0])) as Record<PenaltyKind, number>;
  for (const h of history) {
    if (isPenalty(h.contract)) counts[h.contract]++;
  }
  return counts;
}

/**
 * `handIndex`. elde `seat` koltuğunun seçebileceği kontratlar.
 * `history` bitmiş eller (bu el hariç). Koz seçilirse renk ayrıca belirtilir.
 */
export function contractOptions(
  rules: TableRules,
  history: readonly HandRecord[],
  handIndex: number,
  seat: Seat,
): ContractKind[] {
  if (rules.selectionMode === "naturel") {
    const fixed = rules.naturelOrder[handIndex];
    return fixed === undefined ? [] : [fixed];
  }
  const rights = selectionRights(history, seat);
  const counts = penaltyCounts(history);
  const options: ContractKind[] = [];
  if (rights.penaltiesLeft > 0) {
    for (const kind of PENALTY_KINDS) {
      if (counts[kind] < rules.maxPerPenalty) options.push(kind);
    }
  }
  if (rights.trumpsLeft > 0 && handIndex >= rules.firstHandsPenaltyOnly) options.push("koz");
  return options;
}
