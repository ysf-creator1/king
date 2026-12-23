/** Dama ve satranç taşları: özgün çizimler (100×100 görüntü kutusu). Renkler Squares.module.css'te. */
import s from "./Squares.module.css";

const BASE = "M26 90q-3 0-3-4 0-7 7-9h40q7 2 7 9 0 4-3 4z";
const SHAPES: Readonly<Record<number, { readonly body: string; readonly lines?: string; readonly dots?: readonly (readonly [number, number, number])[] }>> = {
  1: {
    body: `M50 18a13.500 13.500 0 0 1 9 23.500h5q3 0 3 3t-3 3h-5.500c1 13 6 21 12 29.500H29.500c6-8.500 11-16.500 12-29.500H36q-3 0-3-3t3-3h5A13.500 13.500 0 0 1 50 18z${BASE}`,
    lines: "M41 47.500h18M31 77h38",
  },
  2: {
    body: `M31 77c0-15 11-20 14-32-5 3-9 4-13 9-3 4-8 5-11 2-4-3-3-8 0-12 4-6 6-15 14-21l1-11 9 7c20 1 31 17 30 39 0 8-2 14-5 19z${BASE}`,
    lines: "M31 77h39M56 25c9 6 13 17 12 32M24 49l3-2",
    dots: [[40, 33, 2.8]],
  },
  3: {
    body: `M50 9a5.500 5.500 0 0 1 3.500 9.700C64 27 69 37 65 48q-2 6-7 8h5q3 0 3 3t-3 3h-4c1 6 4 11 9 15H32c5-4 8-9 9-15h-4q-3 0-3-3t3-3h5q-5-2-7-8c-4-11 1-21 11.500-29.300A5.500 5.500 0 0 1 50 9z${BASE}`,
    lines: "M55 28l-7 13M42 56h16M41 62h18M32 77h36",
  },
  4: {
    body: `M28 17h10v7h7v-7h10v7h7v-7h10v18l-7 6v24l6 12H29l6-12V41l-7-6z${BASE}`,
    lines: "M35 41h30M35 65h30M29 77h42M31 33h38",
  },
  5: {
    body: `M50 13a4.500 4.500 0 0 1 2 8.500l7 19 11-14.500a4.500 4.500 0 1 1 4 2.500L68 57q-2 3-1 7l4 13H29l4-13q1-4-1-7l-6-28.500a4.500 4.500 0 1 1 4-2.500l11 14.500 7-19A4.500 4.500 0 0 1 50 13z${BASE}`,
    lines: "M33 57h34M32.500 65h35M29 77h42",
  },
  6: {
    body: `M47 6h6v6h6v6h-6v7c5-3 10-4 15-2 9 4 10 15 4 23-4 5-5 8-5 13l4 18H29l4-18c0-5-1-8-5-13-6-8-5-19 4-23 5-2 10-1 15 2v-7h-6v-6h6z${BASE}`,
    lines: "M50 26v28M33 59h34M31.500 67h37M29 77h42",
  },
};

/** Satranç taşı: `piece` 1–6, eksi siyah. */
export function ChessPiece({ piece }: { piece: number }) {
  const shape = SHAPES[Math.abs(piece)]!;
  return (
    <svg className={[s.chess, piece > 0 ? s.ivory : s.ebony].join(" ")} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <path className={s.body} d={shape.body} />
      {shape.lines && <path className={s.lines} d={shape.lines} />}
      {shape.dots?.map(([x, y, r]) => <circle key={x} className={s.dot} cx={x} cy={y} r={r} />)}
    </svg>
  );
}

/** Dama taşı: iç içe halkalı ahşap pul; dama olunca ortasında taç. */
export function DamaPiece({ piece }: { piece: number }) {
  return (
    <svg className={[s.disc, piece > 0 ? s.ivory : s.ebony].join(" ")} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle className={s.rim} cx="50" cy="54" r="40" />
      <circle className={s.body} cx="50" cy="49" r="40" />
      <circle className={s.ring} cx="50" cy="49" r="31" />
      {Math.abs(piece) === 2 ? <path className={s.crown} d="M29 63l-4-28 13 11 12-19 12 19 13-11-4 28zM30 67h40v5H30z" /> : <circle className={s.ring} cx="50" cy="49" r="20" />}
    </svg>
  );
}
