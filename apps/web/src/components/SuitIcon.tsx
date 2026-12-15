import type { Suit } from "@king/engine";
import { SUIT_PATHS } from "./suitPaths";

export const RED_SUITS: ReadonlySet<Suit> = new Set(["H", "D"]);

export function SuitIcon({ suit, size = 20, className }: { suit: Suit; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className} focusable="false">
      <path d={SUIT_PATHS[suit]} fill="currentColor" />
    </svg>
  );
}
