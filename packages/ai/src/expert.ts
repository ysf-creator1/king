/**
 * Ekstra zor (docs/AI.md §2): Zor + olasılık örneklemesi (determinizasyon / Monte Carlo).
 *
 * Bilinmeyen kartları çıkarımlara uyan rastgele dağılımlarla yeniden dağıtır, her yasal kart için
 * eli sonuna kadar Zor gibi oynatır ve beklenen puanı en iyi olan kartı seçer. Kontrat seçiminde
 * her seçeneği aynı örneklerle dener. Örnekler YALNIZ çıkarımlara dayanır.
 *
 * Kararlar tohumludur: aynı görüş ve aynı rng aynı kararı verir. Süre bütçesi yalnız güvenlik
 * içindir (çok yavaş cihazlar); normalde örnek sayısı sınırı önce dolar.
 */
import {
  PENALTY_CARD_COUNT,
  SEATS,
  SUITS,
  handTotal,
  isPenalty,
  type CardId,
  type ContractKind,
  type PlayerView,
} from "@king/engine/view";
import { CARD_COUNT, ID_OF, indexOf, suitIndex } from "./cardIndex.js";
import { strategicAdjustment } from "./contractChoice.js";
import { heuristicCard } from "./heuristics.js";
import { infer, type Inference } from "./inference.js";
import { contextFromView, countingKnowledge } from "./knowledge.js";
import type { CardPolicy, ContractChoice } from "./policy.js";
import { sampleHands } from "./sample.js";
import { rollout, type SimStart } from "./simulate.js";

export interface ExpertOptions {
  /** Kart seçiminde en çok örnek (dağıtım) sayısı. */
  readonly samples: number;
  /** Kontrat seçiminde en çok örnek sayısı. */
  readonly selectionSamples: number;
  /** Güvenlik süresi (ms); dolunca o ana kadarki örneklerle karar verilir. 0: sınırsız. */
  readonly timeBudgetMs: number;
  /** Süre ölçümü (test için değiştirilebilir). */
  readonly now?: () => number;
}

export const DEFAULT_EXPERT_OPTIONS: ExpertOptions = { samples: 200, selectionSamples: 40, timeBudgetMs: 800 };

/** Süre dolsa da en az bu kadar örnek alınır. */
const MIN_SAMPLES = 8;

function sampledIndices(inference: Inference, rng: () => number): number[][] {
  return sampleHands(inference, rng).map((h) => h.map(indexOf));
}

function voidsFrom(inference: Inference): boolean[][] {
  return SEATS.map((s) => SUITS.map((suit) => inference.voids[s].includes(suit)));
}

export function createExpertPolicy(options: ExpertOptions = DEFAULT_EXPERT_OPTIONS): CardPolicy {
  const now = options.now ?? Date.now;
  const outOfTime = (started: number, done: number) =>
    options.timeBudgetMs > 0 && done >= MIN_SAMPLES && now() - started > options.timeBudgetMs;

  function chooseCard(view: PlayerView, legal: readonly CardId[], rng: () => number): CardId {
    if (legal.length === 0) throw new Error("Yasal kart yok");
    if (legal.length === 1) return legal[0]!;
    const started = now();
    const inference = infer(view);
    const ctx = contextFromView(view, legal);
    const fallback = heuristicCard(ctx, countingKnowledge(inference));

    const played = new Array<boolean>(CARD_COUNT).fill(false);
    for (const t of view.trickHistory) for (const p of t.plays) played[indexOf(p.card)] = true;
    for (const p of view.currentTrick.plays) played[indexOf(p.card)] = true;
    const base: Omit<SimStart, "hands"> = {
      rules: view.rules,
      contract: ctx.contract,
      trump: ctx.trump,
      me: view.seat,
      trick: ctx.trick,
      trickIndex: ctx.trickIndex,
      trumpBroken: view.trumpBroken,
      heartsBroken: view.heartsBroken,
      played,
      voids: voidsFrom(inference),
      penaltiesLeft: ctx.penaltiesLeft,
    };

    const totals = new Float64Array(ctx.legal.length);
    let done = 0;
    while (done < options.samples && !outOfTime(started, done)) {
      const start: SimStart = { ...base, hands: sampledIndices(inference, rng) };
      ctx.legal.forEach((card, i) => {
        totals[i] = totals[i]! + rollout(start, card);
      });
      done++;
    }

    // Eşitlikte Zor'un seçimi kalır.
    let best = ctx.legal.indexOf(fallback);
    for (let i = 0; i < ctx.legal.length; i++) if (totals[i]! > totals[best]! + 1e-9) best = i;
    return ID_OF[ctx.legal[best]!]!;
  }

  function chooseContract(view: PlayerView, legal: readonly ContractKind[], rng: () => number): ContractChoice {
    const choices = legal.flatMap((contract): ContractChoice[] =>
      contract === "koz" ? SUITS.map((trump) => ({ contract, trump })) : [{ contract, trump: null }],
    );
    if (choices.length === 1) return choices[0]!;
    const started = now();
    const inference = infer(view);
    const noVoids = SEATS.map(() => [false, false, false, false]);
    const notPlayed = new Array<boolean>(CARD_COUNT).fill(false);
    const totals = new Float64Array(choices.length);
    let done = 0;
    while (done < options.selectionSamples && !outOfTime(started, done)) {
      const hands = sampledIndices(inference, rng);
      choices.forEach((choice, i) => {
        const start: SimStart = {
          rules: view.rules,
          contract: choice.contract,
          trump: choice.trump === null ? -1 : suitIndex(choice.trump),
          me: view.seat,
          hands,
          trick: [],
          trickIndex: 0,
          trumpBroken: false,
          heartsBroken: false,
          played: notPlayed,
          voids: noVoids,
          penaltiesLeft: isPenalty(choice.contract) ? (PENALTY_CARD_COUNT[choice.contract] ?? 0) : 0,
        };
        totals[i] = totals[i]! + rollout(start, null);
      });
      done++;
    }
    let best = 0;
    let bestScore = -Infinity;
    choices.forEach((choice, i) => {
      // Avantaj: beklenen puan − adil pay (toplamın dörtte biri) + Zor'un stratejik düzeltmesi.
      const score =
        totals[i]! / Math.max(1, done) - handTotal(choice.contract, view.rules) / 4 + strategicAdjustment(choice.contract, view);
      if (score > bestScore + 1e-9) {
        bestScore = score;
        best = i;
      }
    });
    return choices[best]!;
  }

  return {
    difficulty: "expert",
    chooseCard,
    chooseContract,
    wantsRedeal: () => true,
  };
}

export const expertPolicy: CardPolicy = createExpertPolicy();
