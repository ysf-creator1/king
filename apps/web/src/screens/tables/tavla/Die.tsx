import b from "./Tavla.module.css";

const DOTS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  1: [[2, 2]],
  2: [[1, 1], [3, 3]],
  3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [1, 3], [3, 1], [3, 3]],
  5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]],
  6: [[1, 1], [1, 2], [1, 3], [3, 1], [3, 2], [3, 3]],
};

/** Düz zar (Kız tavlası). Tavla tahtasının üç boyutlu zarı `Stage.ts` içindedir. */
export function Die({ value, used }: { value: number; used: boolean }) {
  return (
    <svg className={[b.die, used ? b.used : ""].join(" ")} viewBox="0 0 4 4" aria-hidden="true">
      <rect x="0.1" y="0.1" width="3.8" height="3.8" rx="0.7" />
      {DOTS[value]!.map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="0.38" />
      ))}
    </svg>
  );
}
