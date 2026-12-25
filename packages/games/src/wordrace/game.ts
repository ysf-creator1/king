/** Word Race: ortak yarış motoru (kelimeyarisi/race.ts) İngilizce kelimelerle; kelime bulununca Türkçesi görünür. */
import { createRace } from "../kelimeyarisi/race.js";
import { englishFor, wordRacePuzzles } from "./bank.js";
import { RACE_CATEGORIES, RACE_LEVELS, WORD_RACE_FIELDS } from "./view.js";

export const wordRaceGame = createRace({
  id: "wordRace",
  fields: WORD_RACE_FIELDS,
  alphabet: "abcdefghijklmnopqrstuvwxyz",
  puzzles: wordRacePuzzles,
  answersFor: englishFor,
  categories: RACE_CATEGORIES,
  vague: [],
  phrases: "phrases",
  levels: RACE_LEVELS,
  climb: [0.15, 0.35, 0.6, 0.8, 0.95, 2],
});
