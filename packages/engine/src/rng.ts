/**
 * Tohumlu rastgelelik (mulberry32). Durum tek bir 32 bit sayıdır; `GameState` içinde saklanır.
 * Aynı tohum her zaman aynı dağıtımı verir. Bu durum oyunculara ASLA gösterilmez:
 * ondan dağıtım yeniden hesaplanabilir.
 */
/** Bir sonraki sayı [0, 1) ve yeni durum. */
export function nextRandom(state: number): [value: number, next: number] {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

/** Fisher–Yates karıştırma; karışmış kopya ve yeni durum. */
export function shuffle<T>(items: readonly T[], state: number): [T[], number] {
  const out = [...items];
  let s = state;
  for (let i = out.length - 1; i > 0; i--) {
    const [r, n] = nextRandom(s);
    s = n;
    const j = Math.floor(r * (i + 1));
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return [out, s];
}

/** Test ve simülasyon için durum tutan üretici: `() => [0, 1)`. */
export function createRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    const [r, n] = nextRandom(s);
    s = n;
    return r;
  };
}
