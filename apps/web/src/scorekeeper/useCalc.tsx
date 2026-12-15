import { createContext, useContext, type ReactNode } from "react";
import { useStore } from "zustand";
import { defaultStore } from "../game/storage";
import { createCalcRepository, defaultLocalStorage } from "./repository";
import { createCalcStore, type CalcState, type CalcStore } from "./store";

const CalcContext = createContext<CalcStore | null>(null);

let fallback: CalcStore | null = null;

/** Uygulamanın Hesaplayıcı deposu (IndexedDB + localStorage yedeği). */
export function appCalcStore(): CalcStore {
  fallback ??= createCalcStore({ repo: createCalcRepository(defaultStore(), defaultLocalStorage()) });
  return fallback;
}

export function CalcStoreProvider({ store, children }: { store: CalcStore; children: ReactNode }) {
  return <CalcContext.Provider value={store}>{children}</CalcContext.Provider>;
}

export function useCalcStore(): CalcStore {
  return useContext(CalcContext) ?? appCalcStore();
}

/** Depodan seçici ile okur. Seçici yeni nesne döndürmemeli. */
export function useCalc<T>(selector: (s: CalcState) => T): T {
  return useStore(useCalcStore(), selector);
}
