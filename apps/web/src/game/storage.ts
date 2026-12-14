/**
 * Kalıcı veri: IndexedDB üzerinde küçük bir anahtar–değer deposu (SPEC §2).
 * IndexedDB yoksa (eski tarayıcı, gizli sekme kısıtı, test ortamı) bellekte tutulur.
 */
export interface KeyValueStore {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

const DB_NAME = "king";
const STORE_NAME = "kv";

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function createIndexedDbStore(factory: IDBFactory): KeyValueStore {
  let db: Promise<IDBDatabase> | null = null;
  const open = () => {
    db ??= new Promise((resolve, reject) => {
      const req = factory.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return db;
  };
  const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const tx = (await open()).transaction(STORE_NAME, mode);
    const result = await request(fn(tx.objectStore(STORE_NAME)));
    if (mode === "readwrite") {
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    }
    return result;
  };
  return {
    get: <T>(key: string) => run("readonly", (s) => s.get(key) as IDBRequest<T | undefined>),
    set: async (key, value) => {
      await run("readwrite", (s) => s.put(value, key));
    },
    delete: async (key) => {
      await run("readwrite", (s) => s.delete(key));
    },
  };
}

export function createMemoryStore(): KeyValueStore {
  const data = new Map<string, unknown>();
  return {
    get: async <T>(key: string) => structuredClone(data.get(key)) as T | undefined,
    set: async (key, value) => {
      data.set(key, structuredClone(value));
    },
    delete: async (key) => {
      data.delete(key);
    },
  };
}

/** Ortamdaki en iyi depo. */
export function defaultStore(): KeyValueStore {
  return typeof indexedDB === "undefined" ? createMemoryStore() : createIndexedDbStore(indexedDB);
}

/**
 * Yazmaları sırayla uygular ve birleştirir: aynı anda tek yazma sürer, bekleyenlerden
 * yalnız sonuncusu yapılır. Hızlı oyunda kuyruk birikmez; son durum (ya da silme) hemen yazılır.
 */
export function serialWriter(store: KeyValueStore, key: string) {
  let pending: (() => Promise<void>) | null = null;
  let running: Promise<void> | null = null;

  const drain = async () => {
    while (pending !== null) {
      const op = pending;
      pending = null;
      try {
        await op();
      } catch (error) {
        console.warn("Kayıt yazılamadı", error);
      }
    }
    running = null;
  };

  const enqueue = (op: () => Promise<void>) => {
    pending = op;
    running ??= drain();
    return running;
  };

  return {
    save: (value: unknown) => enqueue(() => store.set(key, value)),
    clear: () => enqueue(() => store.delete(key)),
    /** Bekleyen yazmalar bitince çözülür. */
    flush: () => running ?? Promise.resolve(),
  };
}
