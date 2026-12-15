import { DEFAULT_COACH_OPTIONS } from "@king/ai";
import { computeAdvice, type CoachFn } from "../game/coach";
import { DEFAULT_TRAINING, PRESETS, type Supports, type TrainingSettings } from "../game/training";

/** Testlerde hızlı ve deterministik koç (gerçek hesap, az örnek). */
export const quickCoach: CoachFn = (request) =>
  computeAdvice(request, { ...DEFAULT_COACH_OPTIONS, samples: 4, selectionSamples: 2, timeBudgetMs: 0 });

/** Başlangıç ayarları + verilen destek değişiklikleri. */
export function trainingWith(supports: Partial<Supports> = {}, rest: Partial<TrainingSettings> = {}): TrainingSettings {
  return { ...DEFAULT_TRAINING, ...rest, supports: { ...PRESETS.beginner.supports, ...supports } };
}

export const TRAINING_OFF: TrainingSettings = trainingWith({
  suggestion: false,
  dimIllegal: false,
  tracker: false,
  voids: false,
  penaltyCounter: false,
  moveRating: false,
  undo: false,
});
