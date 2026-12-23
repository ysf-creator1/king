import { useLayoutEffect, useSyncExternalStore } from "react";
import { CARD_BOOST } from "./settings";
import { useGame } from "./useGame";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Kart ve taş ölçeği (1 = telefonun 70×100 px kartı). Telefonda 1; tablette kısa kenara,
 * bilgisayarda ekran yüksekliğine göre büyür: kart yüksekliği ≈ ekranın %20'si (140–220 px).
 * Yatay düzen koşulu `useLandscape` ile aynı (geniş ve alçak = yan dönük telefon).
 */
export function cardScaleFor(width: number, height: number): number {
  if (width > height && height <= 560) return 1;
  if (width >= 960 && width / height >= 1.25) return Math.round(clamp((height * 0.2) / 100, 1.4, 2.2) * 100) / 100;
  const short = Math.min(width, height);
  if (short >= 600) return Math.round(clamp(short / 560, 1.1, 1.5) * 100) / 100;
  return 1;
}

function subscribe(change: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("resize", change);
  return () => window.removeEventListener("resize", change);
}

function snapshot(): number {
  // Test ortamında (matchMedia yok) ölçek 1: yerleşim telefondaki gibi.
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return 1;
  return cardScaleFor(window.innerWidth, window.innerHeight);
}

export function useCardScale(): number {
  return useSyncExternalStore(subscribe, snapshot, () => 1);
}

/** Ölçeği CSS'e verir (`--card-k`): kart, taş ve küçük kart arkaları bununla büyür. */
export function useCardScaleVar(): void {
  const k = useCardScale();
  useLayoutEffect(() => {
    document.documentElement.style.setProperty("--card-k", String(k));
  }, [k]);
}

/** Ayarlar → Kart ve taş boyu katı (Normal 1, Büyük 1,2). CSS'te aynı değer `--card-b`. */
export function useCardBoost(): number {
  return CARD_BOOST[useGame((s) => s.settings.cardSize)];
}
