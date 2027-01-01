/** Yerdeki taşların boyu ve çiftlerin sütun sayısı: taş sayısına değil, kapladıkları yere göre (Kastet, 101). */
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

/** Sütun sayısı değişsin diye taşların en az bu kat büyümesi gerekir: her çiftte dizilim oynamasın. */
export const WORTH = 1.08;

/** Bir sütun sayısında yerdeki en küçük taşın eni ve listelerin görünmeyen (kaydırılan) boyu; 0 ise hepsi sığıyor. */
export interface Columns {
  readonly cols: number;
  readonly tile: number;
  readonly hidden: number;
}

/** Çiftlerin sütun sayısı: önce en az kaydıran, sonra taşları belirgin büyüten; eşitse şimdiki, o da yoksa en az sütun. */
export function pickColumns(current: number, options: readonly Columns[]): number {
  const better = (a: Columns, b: Columns) => (a.hidden !== b.hidden ? a.hidden < b.hidden : a.tile > b.tile * WORTH);
  let best = options.find((o) => o.cols === current) ?? options[0]!;
  for (const option of options) if (better(option, best)) best = option;
  // Yer açılınca (yeni el) az sütun da aynı boyu veriyorsa ona dönülür: perlere en çok yer kalsın.
  return options.find((o) => o.hidden === best.hidden && o.tile >= best.tile)!.cols;
}

const scales = new WeakMap<HTMLElement, number>();

/**
 * Taşları sığdırır. `trial`: yalnız dener; boy hatırlanmaz ve hep en büyükten başlanır. Sütun seçenekleri böyle
 * ölçülür: şimdiki boydan başlansa aynı taşlar bir ölçümde tek, öbüründe iki sütunu seçer, dizilim gidip gelirdi.
 */
function fitList(list: HTMLElement, trial = false): void {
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
  const scale = pickScale(trial ? 1 : (scales.get(list) ?? 1), (tried) => {
    apply(tried);
    const covered = items.reduce((sum, el) => sum + (el.offsetWidth + gapX) * (el.offsetHeight + gapY), 0);
    return { fits: fitsIn(list), area: covered / ((width + gapX) * (height + gapY)) };
  });
  apply(scale);
  // Son boy geçişler açılmadan yerleşsin.
  void list.offsetHeight;
  delete list.dataset.measuring;
  if (!trial) scales.set(list, scale);
}

const fitsIn = (list: HTMLElement) => list.scrollHeight <= list.clientHeight && list.scrollWidth <= list.clientWidth;

/**
 * `box` içindeki `data-fit` listelerinin taşlarını yere sığdırır (stil: Tiles.module.css `.fit`). Her çizimde,
 * uçuşlar ölçülmeden önce ve kutunun boyu değişince çalışır. Yan sütun (çiftler) ana listenin enini
 * değiştirdiği için sondan başa gidilir. `data-columns` (en çok sütun) olan listenin sütun sayısı da seçilir (`--cols`).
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

/** Kutunun son yerleşimi: yerdeki taşlar ve yerin boyu aynıysa (ıstaka dizildi, sıra geçti) hiçbir şey oynamaz. */
const settled = new WeakMap<HTMLElement, string>();

function signature(lists: readonly HTMLElement[]): string {
  return lists
    .map((list) => {
      const css = getComputedStyle(list);
      // Perlerin şimdiki ölçüsü: yeni per, uzayan per ya da değişen boy hemen belli olur (her oyunun per yapısı ayrı).
      const sizes = ([...list.children] as HTMLElement[]).map((el) => `${el.offsetWidth}x${el.offsetHeight}`).join();
      return [list.clientWidth, list.clientHeight, css.getPropertyValue("--tile-max"), css.getPropertyValue("--tile-min"), sizes].join("|");
    })
    .join("/");
}

function fitAll(box: HTMLElement): void {
  const lists = [...box.querySelectorAll<HTMLElement>("[data-fit]")].reverse();
  if (lists.every((list) => scales.has(list)) && settled.get(box) === signature(lists)) return;
  const side = lists.find((list) => list.dataset.columns);
  if (side && side.clientHeight > 0) {
    const max = Math.min(Number(side.dataset.columns), side.children.length);
    const setColumns = (cols: number) => side.style.setProperty("--cols", String(cols));
    const options = Array.from({ length: max }, (_, i): Columns => {
      setColumns(i + 1);
      for (const list of lists) fitList(list, true);
      // Perler de sayılır: geniş çift sütunu onları daraltıyorsa büyüyen çiftin faydası yok.
      const tiles = lists.flatMap((list) => [...list.querySelectorAll<HTMLElement>("[data-size]")]);
      const hidden = lists.reduce((sum, el) => sum + (el.scrollHeight - el.clientHeight) + (el.scrollWidth - el.clientWidth), 0);
      return { cols: i + 1, tile: Math.min(...tiles.map((el) => el.offsetWidth / Number(el.dataset.size))), hidden };
    });
    setColumns(pickColumns(Number(side.dataset.cols ?? 1), options));
    side.dataset.cols = side.style.getPropertyValue("--cols");
  }
  for (const list of lists) fitList(list);
  settled.set(box, signature(lists));
}
