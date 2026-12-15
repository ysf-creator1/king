import { createContext, useContext, type ReactNode } from "react";
import { useStore } from "zustand";
import { serverUrl } from "./config";
import { createLobbyStore, type LobbyState, type LobbyStore } from "./lobby";

const LobbyContext = createContext<LobbyStore | null>(null);

let fallback: LobbyStore | null = null;

/** Uygulamanın lobi deposu. Bağlantıyı `attachLobby` (App) açar. */
export function appLobbyStore(): LobbyStore {
  fallback ??= createLobbyStore({ url: serverUrl() });
  return fallback;
}

export function LobbyStoreProvider({ store, children }: { store: LobbyStore; children: ReactNode }) {
  return <LobbyContext.Provider value={store}>{children}</LobbyContext.Provider>;
}

export function useLobbyStore(): LobbyStore {
  return useContext(LobbyContext) ?? appLobbyStore();
}

export function useLobby<T>(selector: (s: LobbyState) => T): T {
  return useStore(useLobbyStore(), selector);
}
