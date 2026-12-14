/**
 * `PlayerView`'dan sezgisel karar bağlamı ve bilgi kaynağı (`Knowledge`) üretir.
 * - Orta (`naiveKnowledge`): oynanmış kartları saymaz; yalnız kendi elini ve yerdeki kartları bilir.
 * - Zor (`countingKnowledge`): oynanmış kartları sayar, çıkarımları (renk bitti...) kullanır.
 */
import { PENALTY_CARD_COUNT, SEATS, isPenalty, type CardId, type PlayerView, type Seat } from "@king/engine/view";
import { CARD_COUNT, indexOf, penaltyMask, suitIndex } from "./cardIndex.js";
import type { DecisionContext, Knowledge } from "./heuristics.js";
import type { Inference } from "./inference.js";

export function contextFromView(view: PlayerView, legal: readonly CardId[]): DecisionContext {
  const contract = view.contract;
  if (contract === null) throw new Error("Kontrat seçilmeden kart oynanamaz");
  let penaltiesLeft = 0;
  if (isPenalty(contract)) {
    const pen = penaltyMask(contract);
    let taken = 0;
    for (const t of view.trickHistory) for (const p of t.plays) if (pen[indexOf(p.card)]) taken++;
    penaltiesLeft = (PENALTY_CARD_COUNT[contract] ?? 0) - taken;
  }
  return {
    seat: view.seat,
    contract,
    trump: view.trump === null ? -1 : suitIndex(view.trump),
    rules: view.rules,
    hand: view.hand.map(indexOf),
    legal: legal.map(indexOf),
    trick: view.currentTrick.plays.map((p) => ({ seat: p.seat, card: indexOf(p.card) })),
    trickIndex: view.trickHistory.length,
    penaltiesLeft,
  };
}

/** Sayma yapmayan bilgi: elimde ve yerde olmayan her kart rakiplerde sanılır (Orta). */
export function naiveKnowledge(view: PlayerView): Knowledge {
  const known = new Array<boolean>(CARD_COUNT).fill(false);
  for (const c of view.hand) known[indexOf(c)] = true;
  for (const p of view.currentTrick.plays) known[indexOf(p.card)] = true;
  const others = SEATS.filter((s) => s !== view.seat);
  const total = others.reduce<number>((sum, s) => sum + view.handCounts[s], 0);
  const share = SEATS.map((s) => (s === view.seat || total === 0 ? 0 : view.handCounts[s] / total));
  return {
    out: (c) => !known[c],
    prob: (c, s) => (known[c] ? 0 : share[s]!),
  };
}

/** Sayan ve çıkarım kullanan bilgi (Zor; Ekstra zor da başlangıçta bunu kullanır). */
export function countingKnowledge(inference: Inference): Knowledge {
  const out = new Array<boolean>(CARD_COUNT).fill(false);
  for (const c of inference.unknown) out[indexOf(c)] = true;
  const probs = new Float64Array(CARD_COUNT * 4);
  const others = SEATS.filter((s) => s !== inference.seat);
  const possible = others.map((s) => new Set(inference.possible[s].map(indexOf)));
  const certain = others.map((s) => new Set(inference.certain[s].map(indexOf)));
  // Kesin olmayan kartlar için boş yer: kalan kart sayısı − kesin kart sayısı.
  const free = others.map((s, i) => Math.max(0, inference.counts[s] - certain[i]!.size));
  for (let c = 0; c < CARD_COUNT; c++) {
    if (!out[c]) continue;
    const owner = certain.findIndex((set) => set.has(c));
    if (owner >= 0) {
      probs[c * 4 + others[owner]!] = 1;
      continue;
    }
    let total = 0;
    others.forEach((_, i) => {
      if (possible[i]!.has(c)) total += free[i]!;
    });
    if (total === 0) continue;
    others.forEach((s, i) => {
      if (possible[i]!.has(c)) probs[c * 4 + s] = free[i]! / total;
    });
  }
  return {
    out: (c) => out[c]!,
    prob: (c, s: Seat) => probs[c * 4 + s]!,
  };
}
