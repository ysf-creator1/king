/**
 * Hareket hızı (tasarım turu 4, docs/TESTLER.md): süreler tasarım panosundaki temel değerlerin katı.
 * Kullanıcı denemede "Yavaş"ı (×2) normal buldu: Normal ×2, Hızlı ×1, Anında 0. "Hareketi azalt" da 0.
 * CSS tarafı aynı katı `--motion` değişkeninden okur (App.tsx yazar).
 */
import type { Settings } from "./settings";

export function motionScale(settings: Pick<Settings, "speed" | "reduceMotion">): number {
  if (settings.reduceMotion) return 0;
  return settings.speed === "instant" ? 0 : settings.speed === "fast" ? 1 : 2;
}

/** Tavlada son zardan sonra sıranın kendiliğinden geçmesine kadar bekleme (ms). */
export function autoPassDelay(settings: Pick<Settings, "speed">): number {
  return settings.speed === "instant" ? 300 : settings.speed === "fast" ? 1200 : 2000;
}
