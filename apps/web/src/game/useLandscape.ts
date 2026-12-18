import { useSyncExternalStore } from "react";

/**
 * Yatay düzen mi: yan dönük telefon (geniş ve alçak) ya da bilgisayar/tablet gibi geniş ekran.
 * CSS'teki yatay düzen de aynı koşulu kullanır (`@media (orientation: landscape) and
 * (max-height: 560px), (min-width: 960px) and (min-aspect-ratio: 5/4)`); ikisi değişirse birlikte değiştir.
 */
export const LANDSCAPE_QUERY = "(orientation: landscape) and (max-height: 560px), (min-width: 960px) and (min-aspect-ratio: 5/4)";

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
