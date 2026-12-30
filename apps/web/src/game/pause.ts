/** Bilgisayara karşı ara verme: King ve öbür oyunların depoları ortak kullanır. */

/** Masada kendim oynuyorum: oyun durdurulmadı, yerime bot oynamıyor. */
export const PRESENT = { pausedAt: null, autoplay: false } as const;

/** Yerime bot oynarken el özeti bu kadar görünür, sonra sonraki el başlar (ms). */
export const AUTO_NEXT_MS = 6_000;
