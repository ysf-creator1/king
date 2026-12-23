/**
 * Kelime Yarışı yapay zekâsı: kelimeyi harflerden soru listesine bakarak bulur; zorluğu ne kadar sürede
 * bulduğudur (`botTime`). Kolay yavaştır ve sık sık bulamaz, Zor hızlıdır ama uzun kelimelerde o da düşünür.
 */
import type { Level } from "../core.js";
import { answersFor } from "./bank.js";
import type { KelimeYarisiMove, KelimeYarisiView } from "./view.js";

const PACE: Readonly<Record<Level, { readonly base: number; readonly perLetter: number; readonly miss: number }>> = {
  easy: { base: 16_000, perLetter: 5_500, miss: 0.35 },
  medium: { base: 9_000, perLetter: 3_600, miss: 0.18 },
  hard: { base: 4_500, perLetter: 2_200, miss: 0.06 },
};

/** Botun bu kelimeyi bulacağı an (ms); bulamayacaksa null. `luck` ve `miss`: bu kelime için çekilmiş [0, 1) sayıları. */
export function botTime(level: Level, length: number, luck: number, miss: number): number | null {
  const pace = PACE[level];
  if (miss < pace.miss * (length / 6)) return null;
  // Ortanca çevresinde 0,45–2 kat: bazen şıp diye bulur, bazen takılır.
  return Math.round((pace.base + pace.perLetter * (length - 4)) * 0.45 * Math.pow(4.4, luck));
}

export function decideKelimeYarisi(view: KelimeYarisiView, _level: Level, _random: () => number): KelimeYarisiMove {
  if (view.stage === "reveal") return { type: "ready" };
  const [word] = answersFor(view.letters);
  return word === undefined ? { type: "giveUp" } : { type: "guess", word };
}
