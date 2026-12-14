import type { Suit } from "@king/engine";

/**
 * Renk simgeleri SVG olarak çizilir: ♠♥♦♣ gömülü fontlarda yok ve sistem fontları
 * cihazdan cihaza farklı görünür (CLAUDE.md, bilinen tuzaklar). Şekiller özgündür.
 */
const PATHS: Record<Suit, string> = {
  H: "M12 21.2C9.6 19.5 2.6 14.6 2.6 9.1 2.6 6 5 3.6 7.9 3.6c1.8 0 3.3.9 4.1 2.3.8-1.4 2.3-2.3 4.1-2.3 2.9 0 5.3 2.4 5.3 5.5 0 5.5-7 10.4-9.4 12.1z",
  D: "M12 1.8c2.3 3.6 4.9 6.9 7.6 10.2-2.7 3.3-5.3 6.6-7.6 10.2-2.3-3.6-4.9-6.9-7.6-10.2C7.1 8.7 9.7 5.4 12 1.8z",
  S: "M12 2c2.6 3.4 8.9 7.4 8.9 11.6 0 2.8-2.1 4.6-4.5 4.6-1.5 0-2.7-.6-3.4-1.6.3 2 1.1 3.6 2.7 4.9H8.3c1.6-1.3 2.4-2.9 2.7-4.9-.7 1-1.9 1.6-3.4 1.6-2.4 0-4.5-1.8-4.5-4.6C3.1 9.4 9.4 5.4 12 2z",
  C: "M12 2.4a4.4 4.4 0 0 1 3.6 6.9 4.4 4.4 0 1 1-1.4 7.2c.3 1.9 1.1 3.4 2.6 4.6H7.2c1.5-1.2 2.3-2.7 2.6-4.6a4.4 4.4 0 1 1-1.4-7.2A4.4 4.4 0 0 1 12 2.4z",
};

export const RED_SUITS: ReadonlySet<Suit> = new Set(["H", "D"]);

export function SuitIcon({ suit, size = 20, className }: { suit: Suit; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className} focusable="false">
      <path d={PATHS[suit]} fill="currentColor" />
    </svg>
  );
}
