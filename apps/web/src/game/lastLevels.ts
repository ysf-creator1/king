/** Son oynanan rakip seviyeleri: oyun sayfasındaki "Oyna" bunlarla hemen başlar. */
import { DIFFICULTIES, type Difficulty } from "@king/ai";
import type { OpponentLevels } from "./store";

const KEY = "king.levels";
/** Varsayılan Zor (kullanıcı isteği, 22.12.2026; önce Kolay'dı). */
export const DEFAULT_LEVELS: OpponentLevels = ["hard", "hard", "hard"];
/** Eski varsayılanla (hepsi Kolay) kayıtlı seviyeler bir kez Zor'a çevrilir; sonradan seçilen Kolay korunur. */
const HARD_MARK = "king.levels.hardDefault";

function isLevels(value: unknown): value is OpponentLevels {
  return Array.isArray(value) && value.length === 3 && value.every((v) => DIFFICULTIES.includes(v as Difficulty));
}

export function loadLevels(storage: Storage | undefined = globalThis.localStorage): OpponentLevels {
  try {
    const value: unknown = JSON.parse(storage?.getItem(KEY) ?? "null");
    if (storage && storage.getItem(HARD_MARK) === null) {
      storage.setItem(HARD_MARK, "1");
      if (isLevels(value) && value.every((l) => l === "easy")) {
        saveLevels(DEFAULT_LEVELS, storage);
        return DEFAULT_LEVELS;
      }
    }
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
