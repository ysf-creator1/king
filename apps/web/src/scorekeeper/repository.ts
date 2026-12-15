/**
 * Hesap geçmişinin kaydı (SPEC §2): bütün oturumlar IndexedDB'de tek anahtarda.
 * IndexedDB yazması eşzamansızdır; el kaydedilir kaydedilmez sayfa kapanırsa son yazma kaybolabilir
 * (M2'de süren oyunda görüldü). Bu yüzden en son değişen oturum localStorage'a da eşzamanlı yazılır
 * ve açılışta birleştirilir (yeni olan kalır).
 */
import { serialWriter, type KeyValueStore } from "../game/storage";
import { mergeSessions, parseSession, type CalcSession } from "./model";

export const SESSIONS_KEY = "calc.sessions";
export const MIRROR_KEY = "king.calc.latest";

export interface CalcRepository {
  load(): Promise<CalcSession[]>;
  /** Bütün listeyi yazar (birleştirilerek, sırayla). */
  save(sessions: readonly CalcSession[]): void;
  flush(): Promise<void>;
}

type LocalStorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function parseList(raw: unknown): CalcSession[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(parseSession).filter((s): s is CalcSession => s !== null);
}

export function createCalcRepository(kv: KeyValueStore, local: LocalStorageLike | null): CalcRepository {
  const writer = serialWriter(kv, SESSIONS_KEY);
  return {
    async load() {
      let stored: CalcSession[] = [];
      try {
        stored = parseList(await kv.get<unknown>(SESSIONS_KEY));
      } catch (error) {
        console.warn("Hesap geçmişi okunamadı", error);
      }
      let mirror: CalcSession | null;
      try {
        const text = local?.getItem(MIRROR_KEY);
        mirror = text ? parseSession(JSON.parse(text)) : null;
      } catch {
        mirror = null;
      }
      return mergeSessions(stored, mirror ? [mirror] : []);
    },
    save(sessions) {
      const latest = sessions.reduce<CalcSession | null>((a, s) => (a === null || s.updatedAt > a.updatedAt ? s : a), null);
      try {
        if (latest) local?.setItem(MIRROR_KEY, JSON.stringify(latest));
        else local?.removeItem(MIRROR_KEY);
      } catch {
        // Kota dolu ya da gizli sekme: IndexedDB yazması yine denenir.
      }
      void writer.save(sessions);
    },
    flush: () => writer.flush(),
  };
}

export function defaultLocalStorage(): LocalStorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
