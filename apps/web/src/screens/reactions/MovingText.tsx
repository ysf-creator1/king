import type { CSSProperties } from "react";
import type { TextFx } from "../../reactions/catalog";

/** Harf harf oynayan yazı; kelime ortadan bölünmez. İki kat: altta koyu kenar, üstte renk (kenar komşu harfi kesmesin). */
export function MovingText({ text, fx }: { text: string; fx: TextFx }) {
  const words = text.split(" ");
  const layer = (className: string) => (
    <span className={className}>
      {words.map((word, w) => {
        const start = words.slice(0, w).join("").length;
        return (
          <span key={w}>
            {w > 0 && " "}
            <span className="w">
              {[...word].map((c, i) => (
                <i key={i} style={{ "--i": start + i } as CSSProperties}>
                  {c}
                </i>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
  return (
    <span className={`rx-fx ${fx}`} aria-hidden="true">
      {layer("edge")}
      {layer("fill")}
    </span>
  );
}
