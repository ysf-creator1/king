/**
 * Kendi güç puanların. Sunucu gönderir (lobi ve oda bağlantısı); son bilinen hali `king.ratings`'te durur,
 * internetsizken de görünür.
 */
import { readRatings, type Ratings } from "@king/protocol";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";

const KEY = "king.ratings";
const EMPTY: Ratings = { total: 0, title: 0, games: {} };

function load(): Ratings {
  try {
    return readRatings(JSON.parse(globalThis.localStorage?.getItem(KEY) ?? "null")) ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

export const ratingStore = createStore<{ readonly ratings: Ratings }>()(() => ({ ratings: load() }));

export function receiveRatings(ratings: Ratings): void {
  ratingStore.setState({ ratings });
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(ratings));
  } catch {
    // yok say
  }
}

export const useRatings = (): Ratings => useStore(ratingStore, (st) => st.ratings);
