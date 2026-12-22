import { isReactionId, type ReactionId } from "@king/protocol";

/** Tepki tercihleri (`king.reactions`): son gönderilenler (en yeni başta) ve başkalarının tepkilerini gizleme. */
export interface ReactionPrefs {
  readonly recent: readonly ReactionId[];
  readonly hide: boolean;
}

const KEY = "king.reactions";
export const RECENT_MAX = 8;

export function loadPrefs(): ReactionPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as unknown;
    if (typeof raw !== "object" || raw === null) return { recent: [], hide: false };
    const { recent, hide } = raw as Record<string, unknown>;
    return {
      recent: Array.isArray(recent) ? recent.filter(isReactionId).slice(0, RECENT_MAX) : [],
      hide: hide === true,
    };
  } catch {
    return { recent: [], hide: false };
  }
}

export function savePrefs(prefs: ReactionPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Depolama kapalıysa tercih yalnız bu oturumda kalır.
  }
}

/** Gönderilen tepkiyi listenin başına alır (yinelenen çıkar). Laflar da sayılır ama panelde yalnız emoji/çıkartma sekmesinde görünür. */
export function pushRecent(recent: readonly ReactionId[], id: ReactionId): ReactionId[] {
  return [id, ...recent.filter((r) => r !== id)].slice(0, RECENT_MAX);
}
