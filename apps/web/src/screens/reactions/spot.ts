/**
 * Tepki düğmelerinin yeri: kendi plakamın çevresinde sırayla denenen yerlerden, ekranda yazı, kart,
 * taş ya da düğmeyle çakışmayan ilki. Seçilen yer boş kaldıkça korunur (düğmeler zıplamaz).
 */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface Spot {
  readonly left: number;
  readonly top: number;
  /** Hangi aday (sağ, üst-sağ, üst-sol, sol, alt, sağ alt köşe, sol alt köşe). */
  readonly at: number;
}

export const BTN = 32;
/** Bilgisayarda (geniş ekran, fare) düğmeler büyük. Reactions.module.css'teki sorguyla aynı. */
export const BIG_BTN = 42;
export const DESKTOP_QUERY = "(min-width: 960px) and (pointer: fine)";
export const GAP = 6;
export const EDGE = 6;
const SPACE = 8;

export function buttonSize(): number {
  return typeof window.matchMedia === "function" && window.matchMedia(DESKTOP_QUERY).matches ? BIG_BTN : BTN;
}

/** Alt köşelerde ana ekran çizgisine (iPhone) pay. */
const BOTTOM = 28;

/** Plakaya göre adaylar: sağı, üstü (sağa ve sola yaslı), solu, altı; hepsi doluysa ekranın alt köşeleri. */
function candidates(p: Box, vw: number, vh: number, btn: number): { left: number; top: number }[] {
  const WIDTH = 2 * btn + GAP;
  const BTN = btn;
  const midY = (p.top + p.bottom) / 2 - BTN / 2;
  return [
    { left: p.right + SPACE, top: midY },
    { left: p.right - WIDTH, top: p.top - BTN - GAP },
    { left: p.left, top: p.top - BTN - GAP },
    { left: p.left - SPACE - WIDTH, top: midY },
    { left: p.right - WIDTH, top: p.bottom + GAP },
    { left: vw - WIDTH - EDGE - 4, top: vh - BTN - BOTTOM },
    { left: EDGE + 4, top: vh - BTN - BOTTOM },
  ];
}

/**
 * Balonun yeri: plakanın üstünde; sığmazsa altında (ekranın alt üçte birine, düğmelere inmeden), o da olmazsa en üstte.
 * `hand` verilirse (bilgisayarda kendi tepkim) elin ya da ıstakanın hemen önünde, ortada.
 */
export function bubbleSpot(size: { width: number; height: number }, plate: Box | undefined, hand: Box | undefined, vw: number, vh: number): { left: number; top: number } {
  const at = hand ?? plate;
  const cx = at ? (at.left + at.right) / 2 : vw / 2;
  let top = at ? at.top - size.height - (hand ? 14 : 4) : vh / 2 - size.height / 2;
  if (at && top < EDGE) top = at.bottom + 4 + size.height <= vh * 0.72 ? at.bottom + 4 : EDGE;
  return { left: Math.max(EDGE, Math.min(vw - size.width - EDGE, cx - size.width / 2)), top: Math.max(EDGE, Math.min(vh - size.height - EDGE, top)) };
}

const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export function chooseSpot(plate: Box, obstacles: readonly Box[], vw: number, vh: number, previous: number | null, btn = BTN): Spot {
  const WIDTH = 2 * btn + GAP;
  const BTN = btn;
  const all = candidates(plate, vw, vh, btn);
  const fits = (i: number) => {
    const c = all[i]!;
    const box = { left: c.left - 2, top: c.top - 2, right: c.left + WIDTH + 2, bottom: c.top + BTN + 2 };
    return c.left >= EDGE && c.top >= EDGE && box.right <= vw - EDGE + 2 && box.bottom <= vh - EDGE + 2 && !obstacles.some((o) => overlaps(box, o));
  };
  let at = previous !== null && fits(previous) ? previous : all.findIndex((_, i) => fits(i));
  // Hiçbir yer boş değilse ekrana sığan ilk aday (çakışsa da).
  if (at < 0) at = Math.max(0, all.findIndex((c) => c.left >= EDGE && c.left + WIDTH <= vw - EDGE && c.top >= EDGE && c.top + BTN <= vh - EDGE));
  const c = all[at]!;
  return { at, left: Math.max(EDGE, Math.min(vw - WIDTH - EDGE, c.left)), top: Math.max(EDGE, Math.min(vh - BTN - EDGE, c.top)) };
}

/** Engel sayılanlar: düğme, kart/taş ve boş taş yeri (`data-block`), plaka, resim; ve kendi yazısı olan her öğe. İçleri ayrıca taranmaz. */
const SOLID = "button, [data-fly], [data-block], [data-seat], img, svg, input, canvas, [role=group], [role=img], [role=list]";

/** Öğenin kendi yazılarının kutuları (blok tam genişlikte olsa da yalnız yazının kapladığı yer). */
function textBoxes(el: Element, add: (r: DOMRect) => void): void {
  for (const node of el.childNodes) {
    if (node.nodeType !== 3 || node.textContent!.trim() === "") continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    if (typeof range.getClientRects !== "function") continue;
    for (const r of range.getClientRects()) add(r);
  }
}

/** Masadaki engellerin kutuları (`skip`: tepki katmanının kendisi). Görünmeyen ve 1 px'lik (ekran okuyucu) öğeler sayılmaz. */
export function obstaclesIn(root: HTMLElement, skip: Element | null): Box[] {
  const out: Box[] = [];
  const add = (r: DOMRect) => {
    if (r.width > 4 && r.height > 4) out.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  };
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
    acceptNode(node) {
      const el = node as Element;
      // Kısa süre görünen yüzen öğeler (tepki balonu, kenardaki Dayı) engel değildir.
      if (el === skip || el.hasAttribute("data-float")) return NodeFilter.FILTER_REJECT;
      // Katı öğenin içi taranmaz (kartın çizimleri, düğmenin simgesi).
      if (el.matches(SOLID)) {
        add(el.getBoundingClientRect());
        return NodeFilter.FILTER_REJECT;
      }
      textBoxes(el, add);
      return NodeFilter.FILTER_SKIP;
    },
  });
  while (walker.nextNode());
  return out;
}
