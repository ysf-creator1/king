import { dominoEnds } from "@king/games";
import s from "./Domino.module.css";

/** Bir yarıdaki benekler: 3×3 ızgarada yerler. */
const PIPS: readonly (readonly (readonly [number, number])[])[] = [
  [],
  [[1, 1]],
  [[0, 0], [2, 2]],
  [[0, 0], [1, 1], [2, 2]],
  [[0, 0], [2, 0], [0, 2], [2, 2]],
  [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]],
];

/** Taşın çizimi: 40×80, `a` üstte; merkez (0,0). */
export function DominoShape({ a, b }: { a: number; b: number }) {
  const half = (n: number, y: number) => PIPS[n]!.map(([c, r], i) => <circle key={`${y}-${i}`} className={s.pip} data-n={n} cx={-10 + c * 10} cy={y - 10 + r * 10} r={3.7} />);
  return (
    <>
      <rect className={s.edge} x={-19} y={-37} width={38} height={76} rx={6} />
      <rect className={s.face} x={-19} y={-39} width={38} height={76} rx={6} />
      <path className={s.bar} d="M-14 -1h28" />
      <circle className={s.pin} cx={0} cy={-1} r={2.6} />
      {half(a, -20)}
      {half(b, 18)}
    </>
  );
}

/** Eldeki ya da özetteki tek taş. */
export function DominoFace({ tile }: { tile: number }) {
  const [a, b] = dominoEnds(tile);
  return (
    <svg className={s.tile} viewBox="-20 -40 40 80" aria-hidden="true" focusable="false">
      <DominoShape a={a} b={b} />
    </svg>
  );
}
