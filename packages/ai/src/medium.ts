/**
 * Orta seviye (docs/AI.md §2): kontrata özel sezgisel kurallar; çıkan kartları SAYMAZ, yalnız o anki
 * ele ve yerdeki kartlara bakar. Temel hatalar önce elenir (`guard.ts`). Kontratı basit el gücüyle seçer.
 */
import { chooseByAdvantage } from "./contractChoice.js";
import { ID_OF } from "./cardIndex.js";
import { withoutBlunders } from "./guard.js";
import { heuristicCard } from "./heuristics.js";
import { contextFromView, naiveKnowledge } from "./knowledge.js";
import type { CardPolicy } from "./policy.js";

export const mediumPolicy: CardPolicy = {
  difficulty: "medium",

  chooseCard(view, legal) {
    if (legal.length === 0) throw new Error("Yasal kart yok");
    if (legal.length === 1) return legal[0]!;
    return ID_OF[heuristicCard(contextFromView(view, withoutBlunders(view, legal)), naiveKnowledge(view))]!;
  },

  chooseContract(view, legal) {
    return chooseByAdvantage(view, legal, false);
  },

  wantsRedeal() {
    // Zayıf elle (10'dan büyük kart yok) koz elinde el almak çok zor: her zaman yeniden dağıtım.
    return true;
  },
};
