/** Gönderilmeyi bekleyen notların büyük parçaları (ses, görüntü, masa): localStorage'a sığmaz, IndexedDB'de durur. */
export interface NotePayload {
  readonly name: string;
  /** base64 */
  readonly voice?: { readonly data: string; readonly mime: string };
  /** base64 JPEG */
  readonly photo?: string;
  /** Masanın o anki hâli ya da çökme bilgisi. */
  readonly table?: unknown;
}

export interface Outbox {
  put(id: string, payload: NotePayload): Promise<void>;
  get(id: string): Promise<NotePayload | null>;
  remove(id: string): Promise<void>;
}

/** Bellekte de tutar: IndexedDB kapalıysa (gizli sekme) not uygulama açıkken yine gider. */
export function createOutbox(idb: IDBFactory | undefined = globalThis.indexedDB): Outbox {
  const memory = new Map<string, NotePayload>();
  const open = () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      if (!idb) return reject(new Error("IndexedDB yok"));
      const req = idb.open("king.feedback", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("notes");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB açılamadı"));
      req.onblocked = () => reject(new Error("IndexedDB meşgul"));
    });
  const run = async <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> => {
    try {
      const db = await open();
      try {
        return await new Promise<T>((resolve, reject) => {
          const tx = db.transaction("notes", mode);
          const req = work(tx.objectStore("notes"));
          tx.oncomplete = () => resolve(req.result);
          tx.onerror = tx.onabort = () => reject(tx.error ?? new Error("IndexedDB hatası"));
        });
      } finally {
        db.close();
      }
    } catch {
      return null;
    }
  };
  return {
    async put(id, payload) {
      memory.set(id, payload);
      await run("readwrite", (s) => s.put(payload, id));
    },
    async get(id) {
      return memory.get(id) ?? (await run<NotePayload | undefined>("readonly", (s) => s.get(id) as IDBRequest<NotePayload | undefined>)) ?? null;
    },
    async remove(id) {
      memory.delete(id);
      await run("readwrite", (s) => s.delete(id));
    },
  };
}
