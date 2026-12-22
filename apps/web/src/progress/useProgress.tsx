import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useStore } from "zustand";
import { useGame } from "../game/useGame";
import { useTables } from "../tables/useTables";
import { useOnlineStore } from "../online/useOnline";
import { createProgressStore, type ProgressState, type ProgressStore, type ResultLike } from "./store";
import type { GameResult } from "../game/stats";
import type { Level } from "@king/games";

const ProgressContext = createContext<ProgressStore | null>(null);
let fallback: ProgressStore | null = null;

export function appProgressStore(): ProgressStore {
  fallback ??= createProgressStore();
  return fallback;
}

export function ProgressStoreProvider({ store, children }: { store: ProgressStore; children: ReactNode }) {
  return <ProgressContext.Provider value={store}>{children}</ProgressContext.Provider>;
}

export function useProgressStore(): ProgressStore {
  return useContext(ProgressContext) ?? appProgressStore();
}

export function useProgress<T>(selector: (s: ProgressState) => T): T {
  return useStore(useProgressStore(), selector);
}

const KING_LEVEL: Record<GameResult["levels"][number], Level> = { easy: "easy", medium: "medium", hard: "hard", expert: "hard" };
const ORDER: readonly Level[] = ["easy", "medium", "hard"];

/** King sonucu: seviye masadaki en zayıf rakip (Zor kademesi ancak bütün rakipler Zor'ken sayılır). */
export function kingResultLike(g: GameResult): ResultLike {
  const levels = g.levels.map((l) => KING_LEVEL[l]);
  const level = ORDER[Math.min(...levels.map((l) => ORDER.indexOf(l)))] ?? "easy";
  return { game: "king", endedAt: g.endedAt, level, won: g.won, cast: g.cast, beatBy: g.beatBy };
}

/** Maç sonuçlarını izler ve ilerlemeye ekler (uygulama kökünde bir kez). */
export function ProgressRecorder() {
  const store = useProgressStore();
  const tables = useTables((st) => st.results);
  const king = useGame((st) => st.stats.games);
  useEffect(() => store.getState().sync("tables", tables), [store, tables]);
  useEffect(() => store.getState().sync("king", king.map(kingResultLike)), [store, king]);
  // "Masa sahibi": kendi kurduğum oda (lobide yalnız benim) bir kez sayılır.
  const online = useOnlineStore();
  useEffect(
    () =>
      online.subscribe((next, prev) => {
        const room = next.room;
        if (!room || room.code === prev.room?.code || next.session?.seat !== room.host || room.phase !== "lobby") return;
        if (room.seats.filter((x) => x.kind === "human").length === 1) store.getState().count("hosted");
      }),
    [online, store],
  );
  return null;
}
