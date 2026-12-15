import type { Lesson, Puzzle } from "./model";
import lessonsJson from "./content/lessons.json";
import puzzlesJson from "./content/puzzles.json";

/** Türkçe içerik. Başka dil eklenirse `content/<dil>/` altında aynı biçimde dosyalar yeterli. */
export const LESSONS = lessonsJson as unknown as readonly Lesson[];
export const PUZZLES = puzzlesJson as unknown as readonly Puzzle[];

export function lessonById(id: string): Lesson | undefined {
  return LESSONS.find((l) => l.id === id);
}

export function puzzleById(id: string): Puzzle | undefined {
  return PUZZLES.find((p) => p.id === id);
}
