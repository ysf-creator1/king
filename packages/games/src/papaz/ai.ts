/**
 * Papaz Kimde yapay zekâsı. Kartlar kapalı ve her çekişte karıştığı için seçim tamamen şanstır:
 * üç seviye de rastgele bir kart çeker (docs/kurallar/papaz-kimde.md).
 */
import type { Level } from "../core.js";
import type { PapazMove, PapazView } from "./view.js";

export function decidePapaz(view: PapazView, _level: Level, random: () => number): PapazMove {
  const count = view.target === null ? 1 : view.handCounts[view.target]!;
  return { type: "draw", index: Math.min(count - 1, Math.floor(random() * count)) };
}
