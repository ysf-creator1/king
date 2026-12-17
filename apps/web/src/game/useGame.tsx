import { createContext, useContext, type ReactNode } from "react";
import { useStore } from "zustand";
import { createWorkerDecider } from "./botRunner";
import { createWorkerCoach } from "./coach";
import { createGameStore, type GameStore, type GameStoreState } from "./store";
import { defaultSlot } from "./saveSlot";
import { COACH_ENABLED } from "./training";

const StoreContext = createContext<GameStore | null>(null);

let fallback: GameStore | null = null;

/** Uygulamanın varsayılan deposu (süren oyunu localStorage'a kaydeder; botlar ve koç ayrı Web Worker'larda düşünür). */
export function appStore(): GameStore {
  fallback ??= createGameStore({
    slot: defaultSlot(),
    decide: createWorkerDecider() ?? undefined,
    coach: COACH_ENABLED ? (createWorkerCoach() ?? undefined) : undefined,
  });
  return fallback;
}

export function GameStoreProvider({ store, children }: { store: GameStore; children: ReactNode }) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useGameStore(): GameStore {
  return useContext(StoreContext) ?? appStore();
}

/** Depodan seçici ile okur. Seçici yeni nesne döndürmemeli (ya da `useShallow` ile sarılmalı). */
export function useGame<T>(selector: (s: GameStoreState) => T): T {
  return useStore(useGameStore(), selector);
}
