/** Kelime Yarışı: ortak yarış motoru (race.ts) Türkçe sorularla. */
import { ALPHABET } from "../words/dictionary.js";
import { PUZZLES, answersFor } from "./bank.js";
import { createRace } from "./race.js";
import { KELIMEYARISI_FIELDS, YARIS_CATEGORIES, YARIS_LEVELS } from "./view.js";

export type { KelimeYarisiState } from "./race.js";

export const kelimeYarisiGame = createRace({
  id: "kelimeYarisi",
  fields: KELIMEYARISI_FIELDS,
  alphabet: ALPHABET,
  puzzles: () => PUZZLES,
  answersFor,
  // Çocuk kelimelerinin hepsi başka bir kategoride de var: "Hepsi"nde ayrıca pay almaz.
  categories: YARIS_CATEGORIES.filter((c) => c !== "cocuk"),
  vague: ["cocuk", "diger"],
  phrases: "deyim",
  levels: YARIS_LEVELS,
  climb: [0.3, 0.6, 0.95, 2],
});
