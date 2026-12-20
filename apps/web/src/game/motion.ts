/**
 * Hareket hızı: süreler tasarım panosundaki temel değerlerin katı (docs/TESTLER.md).
 * Ayarlar'da 1–10 arası hız: 5,5 ≈ kat 2 (18.12'deki "Normal"); her adım ×1,2. Anında ve "Hareketi azalt" 0.
 * CSS tarafı aynı katı `--motion` değişkeninden okur (App.tsx yazar).
 */
import { DEFAULT_ANIM_SPEED, type Settings } from "./settings";

type Speed = Pick<Settings, "speed"> & { readonly animSpeed?: number };

/** Hız seviyesi 1–10 (eski "Hızlı" kaydı 7). */
export function speedLevel(settings: Speed): number {
  if (settings.speed === "fast" && settings.animSpeed === undefined) return 7;
  return settings.animSpeed ?? DEFAULT_ANIM_SPEED;
}

/** Bekleme ve hareket katı; anında oyunda 0. */
export function paceOf(settings: Speed): number {
  if (settings.speed === "instant") return 0;
  return Math.round(2 * 1.2 ** (5.5 - speedLevel(settings)) * 100) / 100;
}

export function motionScale(settings: Speed & Pick<Settings, "reduceMotion">): number {
  if (settings.reduceMotion) return 0;
  return paceOf(settings);
}

/** Tavlada son zardan sonra sıranın kendiliğinden geçmesine kadar bekleme (ms). */
export function autoPassDelay(settings: Speed): number {
  return Math.max(300, Math.round(1000 * paceOf(settings)));
}
