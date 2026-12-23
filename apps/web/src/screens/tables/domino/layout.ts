import type { DominoPlaced } from "@king/games";

/**
 * Domino zincirinin yerleşimi: ilk taş ortada; sağ kol sağa, sola kol sola gider, kenara gelince döner (sağ kol
 * aşağı, sol kol yukarı) ve yılan gibi kıvrılır. Birim: yarım taş. Çiftler zincire dik durur.
 */
export interface Spot {
  /** Taşın merkezi ve dönüşü (derece): 0 dik, `a` üstte. */
  readonly x: number;
  readonly y: number;
  readonly turn: number;
}
export interface ChainLayout {
  readonly spots: readonly Spot[];
  /** Yeni taşın geleceği yerler: sol ve sağ uç. */
  readonly ends: { readonly left: Spot; readonly right: Spot };
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
}

type Dir = readonly [number, number];
const RIGHT: Dir = [1, 0];
const LEFT: Dir = [-1, 0];

interface Pen {
  x: number;
  y: number;
  dir: Dir;
  /** Yatay gidiş yönü (dönüşlerde değişir) ve dikey yön. */
  along: Dir;
  readonly fall: number;
  /** Son konan taşın yönüne dik yarı eni. */
  half: number;
}

const TURN: Readonly<Record<string, number>> = { "1,0": -90, "-1,0": 90, "0,1": 0, "0,-1": 180 };

/** `near`: taşın zincire değen ucu `a` mı (sağ kol) `b` mi (sol kol). */
function place(pen: Pen, double: boolean, near: "a" | "b", limit: number): Spot {
  const vertical = pen.dir[1] !== 0;
  if (vertical) {
    // Bir dik taştan sonra ters yöne dönülür.
    pen.along = [-pen.along[0], 0];
    pen.x += pen.along[0] * 0.5;
    pen.y -= pen.fall * 0.5;
    pen.dir = pen.along;
    pen.half = 0.5;
  } else if (!double && pen.x * pen.dir[0] + 2 > limit) {
    // Kenara gelindi: çift olmayan ilk taş dik döner.
    pen.x -= pen.dir[0] * 0.5;
    pen.y += pen.fall * pen.half;
    pen.dir = [0, pen.fall];
  }
  const [dx, dy] = pen.dir;
  const length = double ? 1 : 2;
  const x = pen.x + (dx * length) / 2;
  const y = pen.y + (dy * length) / 2;
  pen.x += dx * length;
  pen.y += dy * length;
  pen.half = double ? 1 : 0.5;
  if (double) return { x, y, turn: dx !== 0 ? 0 : 90 };
  const facing = near === "a" ? pen.dir : ([-dx, -dy] as const);
  return { x, y, turn: TURN[`${facing[0] || 0},${facing[1] || 0}`]! };
}

function build(chain: readonly DominoPlaced[], start: number, limit: number): ChainLayout {
  const double = (p: DominoPlaced) => p.a === p.b;
  const spots: Spot[] = [];
  const first = chain[start]!;
  const wide = double(first) ? 0.5 : 1;
  spots[start] = { x: 0, y: 0, turn: double(first) ? 0 : -90 };
  const half = double(first) ? 1 : 0.5;
  const right: Pen = { x: wide, y: 0, dir: RIGHT, along: RIGHT, fall: 1, half };
  const left: Pen = { x: -wide, y: 0, dir: LEFT, along: LEFT, fall: -1, half };
  for (let i = start + 1; i < chain.length; i++) spots[i] = place(right, double(chain[i]!), "a", limit);
  for (let i = start - 1; i >= 0; i--) spots[i] = place(left, double(chain[i]!), "b", limit);
  const ends = { left: place({ ...left }, false, "b", limit), right: place({ ...right }, false, "a", limit) };
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of [...spots, ends.left, ends.right]) {
    const flat = Math.abs(p.turn) === 90;
    const [w, h] = flat ? [1, 0.5] : [0.5, 1];
    [x0, y0, x1, y1] = [Math.min(x0, p.x - w), Math.min(y0, p.y - h), Math.max(x1, p.x + w), Math.max(y1, p.y + h)];
  }
  return { spots, ends, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
}

/** Masanın en/boy oranına (`ratio`) göre taşların en büyük göründüğü kıvrım seçilir. */
export function layoutChain(chain: readonly DominoPlaced[], start: number, ratio: number): ChainLayout {
  let best: ChainLayout | null = null;
  let bestSize = 0;
  for (let limit = 4; limit <= 16; limit += 1) {
    const layout = build(chain, start, limit);
    const size = Math.min(ratio / layout.box.w, 1 / layout.box.h);
    if (size > bestSize * 1.03) {
      best = layout;
      bestSize = size;
    }
  }
  return best!;
}
