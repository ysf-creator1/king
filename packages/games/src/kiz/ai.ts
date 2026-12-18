/** Kız tavlası yapay zekâsı: seçim yoktur, üç seviye de zar atar (sonuç tamamen şans). */
import type { Level } from "../core.js";
import type { KizMove, KizView } from "./view.js";

export function decideKiz(_view: KizView, _level: Level, _random: () => number): KizMove {
  return { type: "roll" };
}
