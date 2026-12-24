/** Yerdeki taşların boyu: taş sayısına değil, kapladıkları yere göre (Kastet, 101). */
import { useLayoutEffect, type RefObject } from "react";

/** Bir boyda yerin hâli: taşlar kaydırmadan sığıyor mu, perler alanın ne kadarını kaplıyor. */
export interface Fill {
  readonly fits: boolean;
  readonly area: number;
}

/** Küçülünce ulaşılmak istenen doluluk: hemen ardından gelen per için yeniden küçülmesin. */
export const ROOMY = 0.8;
/** Denenen boylar (en büyük boyun katı), %5'lik adımlarla. En küçük boyu CSS (`--tile-min`) belirler. */
export const SCALES: readonly number[] = Array.from({ length: 16 }, (_, i) => Math.round(0.95 ** i * 1000) / 1000);

/**
 * Yeni boy. Yer dolana (taşlar sığmayana) kadar boy değişmez; dolunca %80 doluluğa inecek kadar küçülür.
 * Yer açılınca, büyük boy da rahat sığıyorsa geri büyür. İki eşik ayrı: her hamlede boy oynamaz.
 */
export function pickScale(current: number, probe: (scale: number) => Fill): number {
  let fitting: number | null = null;
  for (const scale of SCALES) {
    const { fits, area } = probe(scale);
    if (!fits) continue;
    // Şimdiki boy sığıyorsa ve daha büyüğü rahat değilse olduğu gibi kalır.
    if (scale <= current || area <= ROOMY) {
      if (scale === current || area <= ROOMY) return scale;
      fitting ??= scale;
    }
  }
  return fitting ?? SCALES.at(-1)!;
}

const scales = new WeakMap<HTMLElement, number>();

function fitList(list: HTMLElement): void {
  const css = getComputedStyle(list);
  const px = (value: string) => parseFloat(value) || 0;
  const width = list.offsetWidth - px(css.paddingLeft) - px(css.paddingRight);
  const height = list.clientHeight - px(css.paddingTop) - px(css.paddingBottom);
  // Gizli ya da yerleşimi olmayan ortam (birim testleri).
  if (width <= 0 || height <= 0) return;
  const [gapX, gapY] = [px(css.columnGap), px(css.rowGap)];
  const items = [...list.children] as HTMLElement[];
  list.dataset.measuring = "";
  list.style.setProperty("--row", `${width}px`);
  const apply = (scale: number) => list.style.setProperty("--fit", String(scale));
  const scale = pickScale(scales.get(list) ?? 1, (tried) => {
    apply(tried);
    const covered = items.reduce((sum, el) => sum + (el.offsetWidth + gapX) * (el.offsetHeight + gapY), 0);
    return { fits: list.scrollHeight <= list.clientHeight, area: covered / ((width + gapX) * (height + gapY)) };
  });
  apply(scale);
  // Son boy geçişler açılmadan yerleşsin.
  void list.offsetHeight;
  delete list.dataset.measuring;
  scales.set(list, scale);
}

/**
 * `box` içindeki `data-fit` listelerinin taşlarını yere sığdırır (stil: Tiles.module.css `.fit`). Her çizimde,
 * uçuşlar ölçülmeden önce ve kutunun boyu değişince çalışır. Yan sütun (çiftler) ana listenin enini
 * değiştirdiği için sondan başa gidilir.
 */
export function useFitTiles(box: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    if (box.current) fitAll(box.current);
  });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => fitAll(el));
    observer.observe(el);
    return () => observer.disconnect();
  }, [box]);
}

function fitAll(box: HTMLElement): void {
  for (const list of [...box.querySelectorAll<HTMLElement>("[data-fit]")].reverse()) fitList(list);
}
