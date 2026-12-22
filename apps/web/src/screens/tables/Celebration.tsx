import type { CSSProperties } from "react";
import s from "./Tables.module.css";

const COLORS = ["#E8B43C", "#fdf3dc", "#C0303A", "#3a7bd5", "#2e9e5b"];
const PIECES = 28;

/** Maçı kazanınca kısa süre yağan renkli kâğıtlar (hareket azaltılmışsa çizilmez). Dokunmayı engellemez. */
export function Celebration() {
  return (
    <div className={s.celebration} aria-hidden="true">
      {Array.from({ length: PIECES }, (_, i) => (
        <span
          key={i}
          style={
            {
              left: `${(i * 37) % 100}%`,
              background: COLORS[i % COLORS.length],
              "--delay": `${(i % 7) * 90}ms`,
              "--drift": `${((i * 53) % 60) - 30}px`,
              "--spin": `${(i % 2 === 0 ? 1 : -1) * (180 + ((i * 29) % 360))}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
