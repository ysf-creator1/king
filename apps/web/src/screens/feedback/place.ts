/**
 * Kenardaki Dayı'nın yeri: ekranın sağ kenarında yazı, kart, taş ve düğmelerin üstüne gelmeyen ilk yer.
 * Sağ kenar doluysa biraz içeride aranır.
 */
import { DESKTOP_QUERY, type Box } from "../reactions/spot";

/** Kafa ve çarpının birlikte kapladığı kutu (Feedback.module.css `.corner` ile aynı). */
export const CORNER_W = 50;
export const CORNER_H = 52;
/** Bilgisayarda (geniş ekran, fare) Dayı daha büyük. */
export const cornerScale = () => (typeof window.matchMedia === "function" && window.matchMedia(DESKTOP_QUERY).matches ? 1.4 : 1);
const EDGE = 2;
const STEP = 6;
const STEP_X = 3;

export interface CornerSpot {
  readonly left: number;
  readonly top: number;
  /** Hiç boş yer yok: en az şeyin üstüne gelen yer. */
  readonly crowded: boolean;
}

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** Komşu düğmeyle arasında bu kadar boşluk kalır (çarpıya basarken yanlışlıkla ona basılmasın). */
const GAP = 2;

export const boxAt = (left: number, top: number, k = 1): Box => ({ left: left - GAP, top: top - GAP, right: left + CORNER_W * k + GAP, bottom: top + CORNER_H * k + GAP });

export function isFree(box: Box, obstacles: readonly Box[]): boolean {
  return !obstacles.some((o) => overlap(box, o) > 0);
}

/** `soft`: kart ve taşın ileride geleceği boş alanlar; önce onların da dışında aranır. */
export function chooseCorner(obstacles: readonly Box[], soft: readonly Box[], vw: number, vh: number, k = 1): CornerSpot {
  const [W, H] = [CORNER_W * k, CORNER_H * k];
  const wanted = vh * 0.62;
  const spots: { left: number; top: number; cost: number }[] = [];
  for (let left = vw - W - EDGE; left >= vw * 0.5; left -= STEP_X)
    for (let top = EDGE; top <= vh - H - EDGE; top += STEP) spots.push({ left, top, cost: (vw - W - EDGE - left) * 4 + Math.abs(top - wanted) });
  spots.sort((a, b) => a.cost - b.cost);
  for (const list of [[...obstacles, ...soft], obstacles]) {
    const free = spots.find((c) => isFree(boxAt(c.left, c.top, k), list));
    if (free) return { left: free.left, top: free.top, crowded: false };
  }
  let best = spots[0]!;
  let least = Infinity;
  for (const c of spots) {
    const covered = obstacles.reduce((sum, o) => sum + overlap(boxAt(c.left, c.top, k), o), 0);
    if (covered < least) [best, least] = [c, covered];
  }
  return { left: best.left, top: best.top, crowded: true };
}

/**
 * Kayan sayfada (ayarlar, listeler): içerik kenara varmıyorsa sağ boşlukta; varıyorsa hep görünen başlığın
 * sağında; orası da doluysa null (CSS: sağ alt köşe).
 */
export function pageCorner(header: Box | null, inHeader: readonly Box[], content: Box | null, vw: number, vh: number, k = 1): CornerSpot | null {
  const left = vw - CORNER_W * k - EDGE;
  if (content !== null && content.right <= left) return { left, top: Math.round(vh * 0.62), crowded: false };
  if (header === null) return null;
  const top = Math.max(EDGE, header.bottom - CORNER_H * k);
  return isFree(boxAt(left, top, k), inHeader) ? { left, top, crowded: false } : null;
}
