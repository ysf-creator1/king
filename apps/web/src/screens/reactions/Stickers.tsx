import type { ReactionId } from "@king/protocol";
import s from "./Reactions.module.css";

/** Kendi çizimimiz animasyonlu çıkartmalar (emoji yazı tipine bağlı değil). Animasyonlar CSS'te; "hareketi azalt"ta durur. */
export function Sticker({ id }: { id: ReactionId }) {
  switch (id) {
    case "s-cay":
      return (
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <g className={s.steam}>
            <path d="M30 22c-4-6 4-8 0-14" />
            <path d="M40 22c-4-6 4-8 0-14" />
            <path d="M50 22c-4-6 4-8 0-14" />
          </g>
          <path d="M24 28h32l-4 38a6 6 0 0 1-6 5H34a6 6 0 0 1-6-5z" fill="#f4efe2" fillOpacity=".35" stroke="#f4efe2" strokeWidth="2" />
          <path d="M27 40h26l-2.6 25a5 5 0 0 1-5 4.5H34.6a5 5 0 0 1-5-4.5z" fill="#b5401f" />
          <ellipse cx="40" cy="74" rx="22" ry="4" fill="#d9d2c0" />
        </svg>
      );
    case "s-uyuma":
      return (
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="34" cy="46" r="22" fill="#E8B43C" />
          <path d="M24 44q4 3 8 0M38 44q4 3 8 0" stroke="#5a3b00" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <ellipse cx="35" cy="57" rx="4" ry="3" fill="#5a3b00" />
          <g className={s.zzz}>
            <text x="52" y="30">
              z
            </text>
            <text x="52" y="30">
              z
            </text>
            <text x="52" y="30">
              Z
            </text>
          </g>
        </svg>
      );
    case "s-ates":
      return (
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <path className={s.flame} d="M40 8c4 14 20 20 20 40a20 20 0 0 1-40 0c0-10 6-14 8-22 4 6 4 10 8 12 0-10 0-20 4-30z" fill="#e8662c" />
          <path className={s.flame} d="M40 34c2 8 10 10 10 20a10 10 0 0 1-20 0c0-6 6-10 10-20z" fill="#E8B43C" />
        </svg>
      );
    case "s-alkis":
      return (
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <g className={s.clapL}>
            <rect x="14" y="24" width="22" height="34" rx="10" fill="#f0c9a0" stroke="#7a4a20" strokeWidth="2" />
          </g>
          <g className={s.clapR}>
            <rect x="44" y="24" width="22" height="34" rx="10" fill="#f0c9a0" stroke="#7a4a20" strokeWidth="2" />
          </g>
          <path d="M40 10v8M28 14l4 6M52 14l-4 6" stroke="#E8B43C" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case "s-tespih":
      return (
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <g className={s.swing}>
            <circle cx="40" cy="8" r="3" fill="#E8B43C" />
            <g fill="#a0283c">
              <circle cx="34" cy="18" r="5" />
              <circle cx="30" cy="29" r="5" />
              <circle cx="30" cy="40" r="5" />
              <circle cx="34" cy="51" r="5" />
              <circle cx="46" cy="18" r="5" />
              <circle cx="50" cy="29" r="5" />
              <circle cx="50" cy="40" r="5" />
              <circle cx="46" cy="51" r="5" />
            </g>
            <circle cx="40" cy="58" r="5" fill="#E8B43C" />
            <path d="M40 63v10" stroke="#E8B43C" strokeWidth="3" />
            <path d="M36 73h8l-4 6z" fill="#E8B43C" />
          </g>
        </svg>
      );
    case "s-saat":
      return (
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="42" r="28" fill="#f6f1e4" stroke="#7a4a20" strokeWidth="4" />
          <g className={s.tick}>
            <path d="M40 42V20" stroke="#C0303A" strokeWidth="4" strokeLinecap="round" />
          </g>
          <circle cx="40" cy="42" r="4" fill="#1c1c1c" />
          <rect x="34" y="6" width="12" height="8" rx="2" fill="#7a4a20" />
        </svg>
      );
    case "s-bomba":
      return (
        <svg viewBox="0 0 80 80" aria-hidden="true" className={s.slam}>
          <path d="M40 4l7 18 19-6-10 17 17 9-19 4 4 19-16-11-12 15-3-19-19 2 13-14L7 28l19 0z" fill="#E8B43C" stroke="#7a4a20" strokeWidth="2" />
          <path d="M40 22l4 10 11-3-6 9 9 5-10 2 2 10-9-6-7 8-2-10-10 1 7-7-7-6h10z" fill="#e8662c" />
          <circle cx="40" cy="40" r="5" fill="#fdf3dc" />
        </svg>
      );
    case "s-kupa":
      return (
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <g className={s.confetti}>
            <rect x="12" y="20" width="5" height="8" rx="1" fill="#C0303A" />
            <rect x="62" y="16" width="5" height="8" rx="1" fill="#8FE0B0" />
            <rect x="20" y="8" width="5" height="8" rx="1" fill="#5b8fe0" />
            <rect x="56" y="34" width="5" height="8" rx="1" fill="#f6f1e4" />
            <rect x="8" y="40" width="5" height="8" rx="1" fill="#E8B43C" />
          </g>
          <g className={s.pop}>
            <path d="M26 14h28v14a14 14 0 0 1-28 0z" fill="#E8B43C" stroke="#7a4a20" strokeWidth="2" />
            <path d="M26 18h-7a7 7 0 0 0 7 12M54 18h7a7 7 0 0 1-7 12" fill="none" stroke="#7a4a20" strokeWidth="3" />
            <path d="M36 42h8v10h-8z" fill="#c99520" />
            <rect x="28" y="52" width="24" height="7" rx="2" fill="#7a4a20" />
            <path d="M34 20l2 6M40 18v8" stroke="#fdf3dc" strokeWidth="2" strokeLinecap="round" opacity=".7" />
          </g>
        </svg>
      );
    default:
      return null;
  }
}
