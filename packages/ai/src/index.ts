import { easyPolicy } from "./easy.js";
import { expertPolicy } from "./expert.js";
import { hardPolicy } from "./hard.js";
import { mediumPolicy } from "./medium.js";
import type { CardPolicy, Difficulty } from "./policy.js";

export { DIFFICULTIES, pick, type CardPolicy, type ContractChoice, type Difficulty } from "./policy.js";
export { easyPolicy, easyRuleCard, EASY_RANDOM_SHARE } from "./easy.js";
export { isBlunder, withoutBlunders } from "./guard.js";
export { mediumPolicy } from "./medium.js";
export { hardPolicy } from "./hard.js";
export { createExpertPolicy, expertPolicy, DEFAULT_EXPERT_OPTIONS, type ExpertOptions } from "./expert.js";
export { infer, type Inference, type InferenceFact, type InferenceReason } from "./inference.js";
export { sampleHands } from "./sample.js";

/** Bu sürümde hazır olan seviyeler. */
export const AVAILABLE_DIFFICULTIES: readonly Difficulty[] = ["easy", "medium", "hard", "expert"];

const POLICIES: Readonly<Record<Difficulty, CardPolicy>> = {
  easy: easyPolicy,
  medium: mediumPolicy,
  hard: hardPolicy,
  expert: expertPolicy,
};

/** Seviyenin politikası. */
export function policyFor(difficulty: Difficulty): CardPolicy {
  return POLICIES[difficulty] ?? easyPolicy;
}
export { AIM_FLOOR, AIM_Z, aimAlternative, aimOf, decideCard, fitsAim, againstAim, type Aim, type CardDecision, type EvalOptions } from "./evaluate.js";
export {
  adviseCard,
  adviseContract,
  cardClasses,
  rate,
  voidFacts,
  DEFAULT_COACH_OPTIONS,
  DEFAULT_THRESHOLDS,
  type Advice,
  type CardAdvice,
  type CardOption,
  type CoachOptions,
  type ContractAdvice,
  type ContractOption,
  type Rating,
  type RateInput,
  type RatingThresholds,
  type Reason,
  type ReasonCode,
} from "./coach.js";
