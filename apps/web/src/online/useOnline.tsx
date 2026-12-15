import { createContext, useContext, type ReactNode } from "react";
import { useStore } from "zustand";
import { timingFor } from "../game/settings";
import { appStore } from "../game/useGame";
import { serverUrl } from "./config";
import { createOnlineStore, type OnlineState, type OnlineStore } from "./store";

const OnlineContext = createContext<OnlineStore | null>(null);

let fallback: OnlineStore | null = null;

/** Uygulamanın çevrimiçi deposu. Bağlantı yalnız çevrimiçi bölümde bir eylemle açılır. */
export function appOnlineStore(): OnlineStore {
  fallback ??= createOnlineStore({
    url: serverUrl(),
    trickHoldMs: () => timingFor(appStore().getState().settings.speed).trickHold,
  });
  return fallback;
}

export function OnlineStoreProvider({ store, children }: { store: OnlineStore; children: ReactNode }) {
  return <OnlineContext.Provider value={store}>{children}</OnlineContext.Provider>;
}

export function useOnlineStore(): OnlineStore {
  return useContext(OnlineContext) ?? appOnlineStore();
}

export function useOnline<T>(selector: (s: OnlineState) => T): T {
  return useStore(useOnlineStore(), selector);
}
