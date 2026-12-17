/** Son oynanan rakip seviyeleri: oyun sayfasındaki "Oyna" bunlarla hemen başlar. */
import { DIFFICULTIES, type Difficulty } from "@king/ai";
import type { OpponentLevels } from "./store";

const KEY = "king.levels";
export const DEFAULT_LEVELS: OpponentLevels = ["easy", "easy", "easy"];

function isLevels(value: unknown): value is OpponentLevels {
  return Array.isArray(value) && value.length === 3 && value.every((v) => DIFFICULTIES.includes(v as Difficulty));
}

export function loadLevels(storage: Storage | undefined = globalThis.localStorage): OpponentLevels {
  try {
    const value: unknown = JSON.parse(storage?.getItem(KEY) ?? "null");
    return isLevels(value) ? value : DEFAULT_LEVELS;
  } catch {
    return DEFAULT_LEVELS;
  }
}

export function saveLevels(levels: OpponentLevels, storage: Storage | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(KEY, JSON.stringify(levels));
  } catch {
    // Depolama kapalıysa yalnız bu oturumda hatırlanır.
  }
}
