/**
 * Bu cihazda son günlerde sorulan sorular (kelime yarışı, `GameModule.question`): yeni oyunda yeniden
 * çıkmasınlar. Bilgisayara karşı ve çevrimiçi oyunlar aynı listeyi kullanır.
 */
import { MAX_SEEN } from "@king/protocol";

/** Bir soru bu kadar süre yeniden sorulmaz. */
export const RECENT_MS = 7 * 24 * 60 * 60_000;
const KEY = "king.games.recentQuestions";

type Entry = readonly [key: string, at: number];

function load(storage: Storage | undefined, now: number): Entry[] {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((e): e is Entry => Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "number" && now - e[1] < RECENT_MS);
  } catch {
    return [];
  }
}

/** Eskiden yeniye. */
export function recentQuestions(storage: Storage | undefined = globalThis.localStorage, now = Date.now()): string[] {
  return load(storage, now).map(([key]) => key);
}

export function rememberQuestion(key: string, storage: Storage | undefined = globalThis.localStorage, now = Date.now()): void {
  const list = [...load(storage, now).filter((e) => e[0] !== key), [key, now] as const].slice(-MAX_SEEN);
  try {
    storage?.setItem(KEY, JSON.stringify(list));
  } catch {
    // Depolama kapalı: yalnız tekrar önlenemez.
  }
}
