import { useSyncExternalStore } from "react";

/**
 * Telefon yan dönük mü: geniş ve alçak ekran. CSS'teki yatay düzen de aynı koşulu kullanır
 * (`@media (orientation: landscape) and (max-height: 560px)`); ikisi değişirse birlikte değiştir.
 */
export const LANDSCAPE_QUERY = "(orientation: landscape) and (max-height: 560px)";

function subscribe(change: () => void): () => void {
  if (typeof matchMedia !== "function") return () => {};
  const list = matchMedia(LANDSCAPE_QUERY);
  list.addEventListener?.("change", change);
  return () => list.removeEventListener?.("change", change);
}

function snapshot(): boolean {
  return typeof matchMedia === "function" && matchMedia(LANDSCAPE_QUERY).matches;
}

export function useLandscape(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
