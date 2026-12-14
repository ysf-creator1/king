/**
 * Zor seviye (docs/AI.md §2): Orta + kart sayma. Oynanmış kartları ve renk bitti çıkarımlarını
 * (`inference.ts`) kullanır; kalan büyük kartları ve kimde hangi rengin bittiğini bilir.
 * Kontrat seçiminde kalan hakları stratejik kullanır (kolay cezaları sona saklar).
 */
import { chooseByAdvantage } from "./contractChoice.js";
import { ID_OF } from "./cardIndex.js";
import { heuristicCard } from "./heuristics.js";
import { infer } from "./inference.js";
import { contextFromView, countingKnowledge } from "./knowledge.js";
import type { CardPolicy } from "./policy.js";

export const hardPolicy: CardPolicy = {
  difficulty: "hard",

  chooseCard(view, legal) {
    if (legal.length === 0) throw new Error("Yasal kart yok");
    if (legal.length === 1) return legal[0]!;
    return ID_OF[heuristicCard(contextFromView(view, legal), countingKnowledge(infer(view)))]!;
  },

  chooseContract(view, legal) {
    return chooseByAdvantage(view, legal, true);
  },

  wantsRedeal() {
    return true;
  },
};
