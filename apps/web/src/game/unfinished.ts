/**
 * Yarım kalan oyunların ömrü (kullanıcı isteği, 26.12.2026): dönülmeyen oyun ana ekranı kalabalıklaştırmasın.
 * 12 saat: akşam bırakılan oyuna sabah dönülebilir, ertesi akşama kalmaz. Süre son hamleden sayılır.
 * Süresi dolan oyun sessizce silinir; kayıp ya da "yarım" sayılmaz.
 * Süreyi değiştirirsen `tr.ts`'teki "12 saat" yazılarını da değiştir.
 */
import { SAVE_KEY } from "./saveSlot";
import { saveCoachLog } from "./coach";

export const UNFINISHED_TTL_MS = 12 * 60 * 60 * 1000;

/** Tarihi olmayan kayıt da eski sayılır. */
export const isStale = (savedAt: number, now: number): boolean => !(now - savedAt <= UNFINISHED_TTL_MS);

const WIPED_MARK = "king.unfinishedWiped";
const TABLE_KEY = /^king\.games\..+\.table$/;

/** Bu sürümün ilk açılışında bütün yarım oyunlar bir kez silinir (depolar okunmadan önce, main.tsx). */
export function wipeUnfinishedOnce(storage: Storage | undefined = globalThis.localStorage): void {
  try {
    if (!storage || storage.getItem(WIPED_MARK) !== null) return;
    storage.setItem(WIPED_MARK, "1");
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)!);
    for (const key of keys) if (key === SAVE_KEY || TABLE_KEY.test(key)) storage.removeItem(key);
    saveCoachLog(null, storage);
  } catch {
    // Depolama kapalı: silinecek kayıt da yoktur.
  }
}

interface Droppable {
  getState(): { dropStale(): void };
}

/** Uygulama kapanmadan arka planda bekleyebilir: öne her gelişinde süresi dolanlar silinir. */
export function attachUnfinishedCleanup(...stores: readonly Droppable[]): () => void {
  const onVisible = () => {
    if (document.visibilityState === "visible") for (const store of stores) store.getState().dropStale();
  };
  document.addEventListener("visibilitychange", onVisible);
  return () => document.removeEventListener("visibilitychange", onVisible);
}
