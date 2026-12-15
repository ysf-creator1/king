/** Kural turu ve bulmaca ilerlemesi (localStorage `king.learn`). */
import { GRADES, type Grade } from "./model";

export interface LearnProgress {
  /** Bitirilen dersler. */
  readonly lessons: readonly string[];
  /** Bulmacalarda ulaşılan en iyi derece. */
  readonly puzzles: Readonly<Record<string, Grade>>;
}

export const EMPTY_PROGRESS: LearnProgress = { lessons: [], puzzles: {} };

const KEY = "king.learn";

export function normalizeProgress(raw: unknown): LearnProgress {
  if (typeof raw !== "object" || raw === null) return EMPTY_PROGRESS;
  const p = raw as { lessons?: unknown; puzzles?: unknown };
  const lessons = Array.isArray(p.lessons) ? p.lessons.filter((x): x is string => typeof x === "string") : [];
  const puzzles: Record<string, Grade> = {};
  if (typeof p.puzzles === "object" && p.puzzles !== null) {
    for (const [id, g] of Object.entries(p.puzzles)) if (GRADES.includes(g as Grade)) puzzles[id] = g as Grade;
  }
  return { lessons: [...new Set(lessons)], puzzles };
}

export function loadProgress(storage: Storage | undefined = globalThis.localStorage): LearnProgress {
  try {
    const raw = storage?.getItem(KEY);
    return raw ? normalizeProgress(JSON.parse(raw)) : EMPTY_PROGRESS;
  } catch {
    return EMPTY_PROGRESS;
  }
}

export function saveProgress(progress: LearnProgress, storage: Storage | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Depolama kapalıysa ilerleme yalnız bu oturumda kalır.
  }
}

export function withLesson(progress: LearnProgress, id: string): LearnProgress {
  return progress.lessons.includes(id) ? progress : { ...progress, lessons: [...progress.lessons, id] };
}

/** Derece yalnız iyileşirse yazılır (en iyi sonuç kalır). */
export function withPuzzle(progress: LearnProgress, id: string, grade: Grade): LearnProgress {
  const prev = progress.puzzles[id];
  if (prev !== undefined && GRADES.indexOf(prev) <= GRADES.indexOf(grade)) return progress;
  return { ...progress, puzzles: { ...progress.puzzles, [id]: grade } };
}
