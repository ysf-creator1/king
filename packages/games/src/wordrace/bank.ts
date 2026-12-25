/** Word Race soruları: İngilizce kelime, Türkçesi, kategorileri ve seviyesi. Liste büyük: ilk oyunda açılır. */
import { lettersKey, type Puzzle } from "../kelimeyarisi/view.js";
import { WORD_RACE_DATA } from "./puzzles.js";
import { RACE_CATEGORIES } from "./view.js";

const parse = (): Puzzle[] =>
  WORD_RACE_DATA.split("~").flatMap((group) => {
    const at = group.indexOf(":");
    // Başlık: seviye, ardından her kategori bir harf (a = listedeki ilk kategori).
    const categories = [...group.slice(1, at)].map((c) => RACE_CATEGORIES[c.charCodeAt(0) - 97]!);
    return group
      .slice(at + 1)
      .split("|")
      .map((entry): Puzzle => {
        const [words, meaning] = entry.split("=") as [string, string];
        const [first, ...others] = words.split("/") as [string, ...string[]];
        return { answers: [first.replace("_", ""), ...others], gap: Math.max(0, first.indexOf("_")), level: Number(group[0]), categories, label: categories[0]!, meaning };
      });
  });

let puzzles: readonly Puzzle[] | null = null;
export const wordRacePuzzles = (): readonly Puzzle[] => (puzzles ??= parse());

let byKey: Map<string, readonly string[]> | null = null;
/** Bu harflerden kurulan kelimeler; yoksa boş. */
export function englishFor(letters: string): readonly string[] {
  byKey ??= new Map(wordRacePuzzles().map((p) => [lettersKey(p.answers[0]!), p.answers]));
  return byKey.get(lettersKey(letters)) ?? [];
}
