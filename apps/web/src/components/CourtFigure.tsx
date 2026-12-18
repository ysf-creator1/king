import type { Suit } from "@king/engine";
import { SUIT_PATHS } from "./suitPaths";
import s from "./PlayingCard.module.css";

/** Başlık: papazda taç, kızda hotoz, valede başlık. Özgün çizim. */
const HAT: Record<11 | 12 | 13, string> = {
  13: "M37 23 L39 11 L44.5 18 L50 8 L55.5 18 L61 11 L63 23 Z",
  12: "M39 23 Q50 9 61 23 Z M47 11 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0",
  11: "M38 25 Q47 11 64 19 L61 25 Z",
};
/** Saç ya da sakal. */
const HAIR: Record<11 | 12 | 13, string> = {
  13: "M40.5 34 Q50 50 59.5 34 Q50 41 40.5 34Z",
  12: "M40 30 Q38 44 44 46 L42 32Z M60 30 Q62 44 56 46 L58 32Z",
  11: "M41 28 Q40 36 43 38 L42 29Z",
};

const RED = "#C0303A";
const BLUE = "#1B5FB5";
const GOLD = "#E8B43C";

/**
 * Resimli kartın iki başlı figürü (Vale, Kız, Papaz): üst yarı çizilir, alt yarı aynısının 180° dönmüşü.
 * Kırmızı renklerde (kupa, karo) üst giysi kırmızı, siyahlarda mavi; alt yarıda tersi.
 */
export function CourtFigure({ rank, suit, red }: { rank: 11 | 12 | 13; suit: Suit; red: boolean }) {
  const half = (robe: string) => (
    <>
      <path d="M16 70 L22 46 Q50 36 78 46 L84 70 Z" fill={robe} />
      <path d="M32 70 L35 49 M50 70 L50 43 M68 70 L65 49" stroke={GOLD} strokeWidth="2.5" />
      <path d="M33 46 Q50 55 67 46 Q50 43 33 46Z" fill={GOLD} />
      <circle cx="50" cy="32" r="9.5" fill="#F1D7B5" stroke="#1C1C1C" strokeWidth="1.2" />
      <path d={HAIR[rank]} fill="#5B3B22" />
      <path d={HAT[rank]} fill={rank === 11 ? BLUE : GOLD} stroke="#1C1C1C" strokeWidth="1.2" />
      <path d={SUIT_PATHS[suit]} transform="translate(64 49) scale(.6)" fill="currentColor" />
    </>
  );
  return (
    <svg className={s.court} viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="98" height="138" rx="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {half(red ? RED : BLUE)}
      <g transform="rotate(180 50 70)">{half(red ? BLUE : RED)}</g>
      <path d="M6 73 L94 67" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}
