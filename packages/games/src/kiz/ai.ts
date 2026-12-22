/** Kız tavlası yapay zekâsı: zarı atar, sonra ilk oynanabilen zarı oynar (sonuç tamamen şans). */
import type { Level } from "../core.js";
import type { KizMove, KizView } from "./view.js";

export function decideKiz(view: KizView, _level: Level, _random: () => number): KizMove {
  const die = view.playable[0];
  return die === undefined ? { type: "roll" } : { type: "play", die };
}
