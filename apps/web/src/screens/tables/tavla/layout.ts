/**
 * Tavla tahtasının ölçüleri (piksel). Dik ekranda toplanan pullar üstte ve altta rafta, yan ekranda sağdaki
 * sütunda durur. Haneler hep benim numaramla: 1-12 alt sıra sağdan sola, 13-24 üst sıra soldan sağa.
 */
import { BAR, OFF } from "@king/games";

/** 0: ben (altta), 1: rakip (üstte). */
export type Owner = 0 | 1;

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Geometry {
  readonly w: number;
  readonly h: number;
  /** Çerçeve kalınlığı, bir hanenin eni, pulun çapı, zarın kenarı. */
  readonly frame: number;
  readonly unit: number;
  readonly disc: number;
  readonly die: number;
  /** Oyun alanının üst kenarı ve boyu; dilimin boyu; hane numarası şeridi. */
  readonly top: number;
  readonly field: number;
  readonly point: number;
  readonly strip: number;
  /** Raf (dik ekran); yan ekranda 0. */
  readonly rail: number;
  readonly trays: readonly [Box, Box];
}

const BAR_UNITS = 0.8;
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));

export function geometry(w: number, h: number, text = 1): Geometry {
  const wide = w / Math.max(1, h) > 1.15;
  const frame = clamp(w * 0.024, 8, 16);
  const unit = Math.max(0, w - 2 * frame) / (wide ? 14.3 : 12 + BAR_UNITS);
  const rail = wide ? 0 : clamp(h * 0.052, 20, 30);
  const strip = 17 * text;
  const top = frame + rail + strip;
  const field = Math.max(0, h - 2 * top);
  const tray = (owner: Owner): Box =>
    wide
      ? { x: frame + unit * 12.95, y: owner === 0 ? top + field / 2 + 4 : top, w: unit * 1.35, h: Math.max(0, field / 2 - 4) }
      : { x: frame + unit * (6 + BAR_UNITS), y: owner === 0 ? h - frame - rail : frame, w: unit * 6, h: rail - 1 };
  return {
    w,
    h,
    frame,
    unit,
    disc: Math.min(unit * 0.93, field * 0.13),
    die: Math.min(clamp(unit * 1.3, 28, 54), field * 0.17),
    top,
    field,
    point: field * 0.43,
    strip,
    rail,
    trays: [tray(0), tray(1)],
  };
}

/** Hanenin orta çizgisi. */
export function columnX(g: Geometry, point: number): number {
  const c = point <= 12 ? 12 - point : point - 13;
  return g.frame + g.unit * (c + 0.5 + (c >= 6 ? BAR_UNITS : 0));
}

export const barX = (g: Geometry): number => g.frame + g.unit * (6 + BAR_UNITS / 2);
export const barWidth = (g: Geometry): number => g.unit * BAR_UNITS;

export interface Spot extends Box {
  /** Toplanmış pul: yandan görünür. */
  readonly edge: boolean;
}

/** Bir pulun yeri (`x`, `y` orta nokta): sahibinin numarasıyla `at` hanesindeki `n` puldan `i`. */
export function spot(g: Geometry, owner: Owner, at: number, i: number, n: number): Spot {
  if (at === OFF) {
    const box = g.trays[owner];
    if (g.rail > 0) {
      const w = box.w / 15.5;
      return { x: box.x + w * (i + 0.75), y: box.y + box.h / 2, w: w - 1.5, h: box.h - 6, edge: true };
    }
    const h = box.h / 15.5;
    return { x: box.x + box.w / 2, y: owner === 0 ? box.y + box.h - h * (i + 0.75) : box.y + h * (i + 0.75), w: box.w - 8, h: Math.max(2, h - 1.5), edge: true };
  }
  const disc = { w: g.disc, h: g.disc, edge: false };
  if (at === BAR) {
    const gap = Math.min(g.disc * 0.8, (g.field * 0.35 - g.disc / 2) / Math.max(1, n - 1));
    return { x: barX(g), y: g.top + g.field / 2 + (owner === 0 ? 1 : -1) * (g.field * 0.13 + i * gap), ...disc };
  }
  const point = owner === 0 ? at : 25 - at;
  const gap = Math.min(g.disc, (g.field * 0.455 - g.disc) / Math.max(1, n - 1));
  const off = g.disc / 2 + 2 + i * gap;
  return { x: columnX(g, point), y: point <= 12 ? g.top + g.field - off : g.top + off, ...disc };
}

/** Tahtadaki bir noktanın hanesi (benim numaramla), `BAR` ya da `OFF`. */
export function pointAt(g: Geometry, x: number, y: number): number {
  const tray = g.trays[0];
  if (g.rail > 0 ? y > tray.y - g.strip / 2 && x > tray.x : x > tray.x) return OFF;
  const c = (x - g.frame) / g.unit;
  if (c >= 6 && c < 6 + BAR_UNITS) return BAR;
  const i = clamp(Math.floor(c > 6 ? c - BAR_UNITS : c), 0, 11);
  return y > g.h / 2 ? 12 - i : 13 + i;
}

/** Zarın durduğu yer: benimkiler sağ yarıda (evim), rakibinkiler solda. */
export function diceSpot(g: Geometry, owner: Owner, i: number, n: number): { x: number; y: number } {
  const middle = g.frame + g.unit * (owner === 0 ? 9 + BAR_UNITS : 3);
  const gap = Math.min(g.die * 1.32, (g.unit * 6 - g.die) / Math.max(1, n - 1));
  return { x: middle + (i - (n - 1) / 2) * gap, y: g.top + g.field / 2 };
}
