/**
 * Geri tuşunun kapatacağı katmanlar: açık paneller ve bir ekranın iç adımları (örn. Hesap tut'ta el
 * girişi). En üstteki önce kapanır; katman kalmayınca ekran değişir (nav/history.ts).
 */
import { useEffect, useRef } from "react";

interface Layer {
  close(): void;
}

const layers: Layer[] = [];
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function layerCount(): number {
  return layers.length;
}

export function subscribeLayers(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Katman ekler; dönen işlev kaldırır (zaten kapandıysa bir şey yapmaz). */
export function pushLayer(close: () => void): () => void {
  const layer: Layer = { close };
  layers.push(layer);
  notify();
  return () => {
    const index = layers.indexOf(layer);
    if (index < 0) return;
    layers.splice(index, 1);
    notify();
  };
}

/** En üstteki katmanı kapatır. Katman yoksa false. */
export function closeTopLayer(): boolean {
  const layer = layers.pop();
  if (layer === undefined) return false;
  layer.close();
  notify();
  return true;
}

/** Bileşen görünürken geri tuşu `onBack`'i çağırır; `undefined` ise katman sayılmaz. */
export function useBackLayer(onBack: (() => void) | undefined): void {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  const active = onBack !== undefined;
  useEffect(() => {
    if (!active) return;
    return pushLayer(() => latest.current?.());
  }, [active]);
}
