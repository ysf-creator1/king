import type { Step } from "@king/games";
import { useLayoutEffect, useRef, type RefObject } from "react";

/** Bir pulun yolu (benim numaramla): `bar` kırık sütunu, `off` toplama yeri. */
export interface CheckerPath {
  readonly owner: "me" | "op";
  /** Uğradığı yerler: ilki çıkış, sonuncusu varış. */
  readonly stops: readonly (number | "bar" | "off")[];
}

/** Adımları aynı pulun zincirlerine böler: bir adım öncekinin vardığı yerden çıkıyorsa aynı pul sayılır. */
export function chainSteps(steps: readonly Step[], toMine: (point: number) => number | "bar" | "off", owner: "me" | "op"): CheckerPath[] {
  const paths: { owner: "me" | "op"; stops: (number | "bar" | "off")[]; end: number }[] = [];
  for (const step of steps) {
    const land = step.from - step.die;
    const open = paths.find((p) => p.end === step.from);
    const stop = land <= 0 ? "off" : toMine(land);
    if (open) {
      open.stops.push(stop);
      open.end = land;
    } else {
      paths.push({ owner, stops: [toMine(step.from), stop], end: land });
    }
  }
  return paths.map(({ owner: o, stops }) => ({ owner: o, stops }));
}

/** Bir yolun süresi (ms): durak başına en çok 300 ms. */
const pathDuration = (path: CheckerPath, scale: number) => {
  const hops = path.stops.length - 1;
  return Math.min(300, 160 + hops * 70) * hops * scale;
};

/** Yollar arası bekleme (ms, temel hızda): rakibin pulları birer birer oynar. */
const PATH_GAP = 150;

/** Bütün yolların sırayla oynanması ne kadar sürer (ms). */
export function motionDuration(paths: readonly CheckerPath[], scale: number): number {
  return paths.reduce((sum, path, i) => sum + pathDuration(path, scale) + (i > 0 ? PATH_GAP * scale : 0), 0);
}

const selectorOf = (stop: number | "bar" | "off") => `[data-point="${stop}"]`;

/** Bir yerin üstündeki son pulun (ya da boşsa tabanının) ekrandaki merkezi. */
function anchor(board: HTMLElement, stop: number | "bar" | "off", owner: "me" | "op", extra: number): { x: number; y: number } | null {
  const place = board.querySelector<HTMLElement>(selectorOf(stop));
  if (!place) return null;
  const box = place.getBoundingClientRect();
  const checkers = place.querySelectorAll<HTMLElement>(`[data-owner="${owner}"]`);
  const last = checkers[checkers.length - 1];
  if (last) {
    const r = last.getBoundingClientRect();
    const upper = place.dataset.row === "upper";
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 + (upper ? 1 : -1) * r.height * extra };
  }
  const size = box.width * 0.92;
  return { x: box.left + box.width / 2, y: place.dataset.row === "upper" ? box.top + size / 2 : box.bottom - size / 2 };
}

/**
 * Pul hareketi: durum değişince varış yerindeki pul çıkış yerinden (ara hanelere uğrayarak) kayar.
 * Web Animations ile, yerleşimi değiştirmeden. `paths` her yeni hamlede yeni dizi olmalı; `id` değişince oynar.
 */
export function useCheckerMotion(board: RefObject<HTMLElement | null>, id: string, paths: readonly CheckerPath[], scale: number): void {
  // İlk çizimdeki hamle oynatılmaz (masaya dönünce eski hamle yeniden kaymasın); geri alınan adım da.
  const played = useRef(new Set([id]));
  useLayoutEffect(() => {
    const el = board.current;
    if (!el || paths.length === 0 || played.current.has(id)) return;
    played.current.add(id);
    if (scale === 0 || typeof el.animate !== "function") return;
    let delay = 0;
    for (const path of paths) {
      const duration = pathDuration(path, scale);
      const at = delay;
      delay += duration + PATH_GAP * scale;
      const end = path.stops.at(-1)!;
      const place = el.querySelector<HTMLElement>(selectorOf(end));
      const movers = place?.querySelectorAll<HTMLElement>(`[data-owner="${path.owner}"]`);
      const mover = movers?.[movers.length - 1];
      if (!mover) continue;
      const to = mover.getBoundingClientRect();
      const cx = to.left + to.width / 2;
      const cy = to.top + to.height / 2;
      // Çıkış: pul oradan ayrıldı, yığının bir üstü. Ara durak: o yerin yığınının üstü.
      const points = path.stops.slice(0, -1).map((stop) => anchor(el, stop, path.owner, 1));
      if (points.some((p) => p === null)) continue;
      const frames = [...(points as { x: number; y: number }[]).map((p) => ({ transform: `translate(${p.x - cx}px, ${p.y - cy}px)` })), { transform: "translate(0, 0)" }];
      // Sırası gelmeyen pul çıkış yerinde bekler (fill: backwards).
      mover.animate(frames, { duration, delay: at, fill: "backwards", easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  });
}
