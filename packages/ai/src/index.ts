import { easyPolicy } from "./easy.js";
import type { CardPolicy, Difficulty } from "./policy.js";

export { DIFFICULTIES, pick, type CardPolicy, type ContractChoice, type Difficulty } from "./policy.js";
export { easyPolicy, easyRuleCard, EASY_RANDOM_SHARE } from "./easy.js";

/** Bu sürümde hazır olan seviyeler. Orta, Zor ve Ekstra zor M3'te eklenecek. */
export const AVAILABLE_DIFFICULTIES: readonly Difficulty[] = ["easy"];

/** Seviyenin politikası. Henüz yazılmamış seviyeler Kolay'a düşer. */
export function policyFor(difficulty: Difficulty): CardPolicy {
  switch (difficulty) {
    case "easy":
    default:
      return easyPolicy;
  }
}
