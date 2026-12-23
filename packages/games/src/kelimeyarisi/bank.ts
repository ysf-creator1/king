/** Kelime Yarışı soruları: ilk kelime sorulan, ardından aynı harflerden kurulan öbür doğru cevaplar. */
import { PUZZLE_DATA } from "./puzzles.js";

export const PUZZLES: readonly (readonly string[])[] = PUZZLE_DATA.split(" ").map((p) => p.split("/"));

const key = (letters: string) => [...letters].sort().join("");
let byKey: Map<string, readonly string[]> | null = null;

/** Bu harflerden kurulan kelimeler; yoksa boş. */
export function answersFor(letters: string): readonly string[] {
  byKey ??= new Map(PUZZLES.map((p) => [key(p[0]!), p]));
  return byKey.get(key(letters)) ?? [];
}
