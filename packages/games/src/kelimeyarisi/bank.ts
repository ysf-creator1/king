/** Kelime Yarışı soruları: ilk kelime sorulan, ardından aynı harflerden kurulan öbür doğru cevaplar. */
import { PUZZLE_DATA } from "./puzzles.js";
import { lettersKey } from "./view.js";

export const PUZZLES: readonly (readonly string[])[] = PUZZLE_DATA.split(" ").map((p) => p.split("/"));

let byKey: Map<string, readonly string[]> | null = null;

/** Bu harflerden kurulan kelimeler; yoksa boş. */
export function answersFor(letters: string): readonly string[] {
  byKey ??= new Map(PUZZLES.map((p) => [lettersKey(p[0]!), p]));
  return byKey.get(lettersKey(letters)) ?? [];
}
