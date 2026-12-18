/**
 * Klasik kart yüzünün simge dizilimi (gerçek iskambil kâğıdındaki gibi). Konumlar kartın
 * genişliğine ve yüksekliğine göre yüzde: sütunlar sol/orta/sağ, satırlar yukarıdan aşağı.
 * Alt yarıdaki simgeler ters durur.
 */
export interface Pip {
  readonly x: number;
  readonly y: number;
  readonly flip: boolean;
}

const L = 37;
const C = 50;
const R = 63;
const TOP = 20;
const BOTTOM = 80;
const MID = (TOP + BOTTOM) / 2;
const at = (fraction: number) => TOP + (BOTTOM - TOP) * fraction;

function pips(list: readonly (readonly [number, number])[]): Pip[] {
  return list.map(([x, y]) => ({ x, y, flip: y > MID + 0.5 }));
}

const SIDE4: readonly (readonly [number, number])[] = [
  [L, TOP],
  [R, TOP],
  [L, BOTTOM],
  [R, BOTTOM],
];
const SIDE6: readonly (readonly [number, number])[] = [...SIDE4, [L, MID], [R, MID]];
const SIDE8: readonly (readonly [number, number])[] = [...SIDE4, [L, at(1 / 3)], [R, at(1 / 3)], [L, at(2 / 3)], [R, at(2 / 3)]];

/** 2–10 arası sayılı kartların simgeleri; As ve resimli kartlar için boş. */
export const PIP_LAYOUT: Readonly<Record<number, readonly Pip[]>> = {
  2: pips([
    [C, TOP],
    [C, BOTTOM],
  ]),
  3: pips([
    [C, TOP],
    [C, MID],
    [C, BOTTOM],
  ]),
  4: pips(SIDE4),
  5: pips([...SIDE4, [C, MID]]),
  6: pips(SIDE6),
  7: pips([...SIDE6, [C, at(0.25)]]),
  8: pips([...SIDE6, [C, at(0.25)], [C, at(0.75)]]),
  9: pips([...SIDE8, [C, MID]]),
  10: pips([...SIDE8, [C, at(1 / 6)], [C, at(5 / 6)]]),
};
