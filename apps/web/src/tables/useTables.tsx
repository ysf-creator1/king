import { createContext, useContext, type ReactNode } from "react";
import { useStore } from "zustand";
import { timingFor } from "../game/settings";
import { appStore } from "../game/useGame";
import { createTablesStore, decideJob, type ModuleDecider, type TablesState, type TablesStore } from "./store";

const TablesContext = createContext<TablesStore | null>(null);
let fallback: TablesStore | null = null;

/** Kararı Web Worker'da hesaplar; Worker yoksa ya da bozulursa ana iş parçacığında. */
function workerDecider(): ModuleDecider | undefined {
  if (typeof Worker === "undefined") return undefined;
  let worker: Worker;
  try {
    worker = new Worker(new URL("./tables.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return undefined;
  }
  const waiting = new Map<number, { resolve(move: unknown): void; reject(error: Error): void }>();
  let nextId = 0;
  let broken = false;
  worker.onmessage = ({ data }: MessageEvent<{ id: number; move?: unknown; error?: string }>) => {
    const entry = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.error !== undefined) entry?.reject(new Error(data.error));
    else entry?.resolve(data.move);
  };
  worker.onerror = () => {
    broken = true;
    for (const entry of waiting.values()) entry.reject(new Error("Worker hatası"));
    waiting.clear();
  };
  return async (job) => {
    if (broken) return decideJob(job);
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, job });
    });
  };
}

/** Uygulamanın yeni oyunlar deposu. */
export function appTablesStore(): TablesStore {
  const decide = fallback === null ? workerDecider() : undefined;
  fallback ??= createTablesStore({ timing: () => timingFor(appStore().getState().settings.speed), ...(decide ? { decide } : {}) });
  return fallback;
}

export function TablesStoreProvider({ store, children }: { store: TablesStore; children: ReactNode }) {
  return <TablesContext.Provider value={store}>{children}</TablesContext.Provider>;
}

export function useTablesStore(): TablesStore {
  return useContext(TablesContext) ?? appTablesStore();
}

export function useTables<T>(selector: (s: TablesState) => T): T {
  return useStore(useTablesStore(), selector);
}
