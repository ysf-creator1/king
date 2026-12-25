import type { CSSProperties } from "react";
import s from "./Tables.module.css";

const BITS = ["😄", "🎉", "😁", "👏", "😄", "✨", "😊", "🎉", "😁", "✨"];

/** "Batmadı :)" balonunun neşesi: üstünde zıplayan gülen yüz, çevreye saçılan küçükler. Yazı balonda; bunlar süs. */
export function Joy() {
  return (
    <span aria-hidden="true">
      {BITS.map((bit, i) => {
        const angle = (i / BITS.length) * 2 * Math.PI;
        const far = i % 2 === 0 ? 1 : 0.72;
        return (
          <span
            key={i}
            className={s.joyBit}
            style={{ "--x": `${Math.round(Math.cos(angle) * 150 * far)}px`, "--y": `${Math.round(Math.sin(angle) * 95 * far)}px`, "--spin": `${i % 2 === 0 ? 40 : -40}deg` } as CSSProperties}
          >
            {bit}
          </span>
        );
      })}
      <span className={s.joyFace}>😄</span>
    </span>
  );
}
