/**
 * Telefonun geri tuşu (ve iPhone'da kenardan kaydırma) bir önceki ekrana döner. Uygulama içi
 * derinlik (açık ekran + katman sayısı) tarayıcı geçmişinde aynı sayıda kayıtla temsil edilir:
 * ileri gidince kayıt eklenir, uygulama içinden geri dönünce aynı sayıda kayıt silinir. Ana
 * ekranda (derinlik 0) geri tuşu uygulamadan çıkar.
 */
export interface NavSource {
  /** Ana ekrandan kaç adım içerideyiz. */
  depth(): number;
  /** Bir adım geri: katmanı kapat ya da önceki ekrana dön. */
  back(): void;
  subscribe(listener: () => void): () => void;
}

const KEY = "depth";
/** Geçmişte geri gitme olayı gelmezse (olmaması gereken durum) bu süre sonra yeniden eşitlenir. */
const STUCK_MS = 1000;

function readDepth(state: unknown): number {
  const value = typeof state === "object" && state !== null ? (state as Record<string, unknown>)[KEY] : undefined;
  return typeof value === "number" && value > 0 ? value : 0;
}

export function attachHistory(nav: NavSource, win: Window = window): () => void {
  let at = readDepth(win.history.state);
  /** Bizim başlattığımız geri gidişin varacağı derinlik; beklenen bir gidiş yoksa null. */
  let target: number | null = null;
  let scheduled: ReturnType<typeof setTimeout> | null = null;
  let stuck: ReturnType<typeof setTimeout> | null = null;

  const settle = (depth: number) => {
    target = null;
    if (stuck !== null) clearTimeout(stuck);
    stuck = null;
    at = depth;
  };

  /** Geçmişte geri gider; `popstate` gelince eşitleme sürer. */
  const unwind = (steps: number) => {
    target = at - steps;
    stuck = setTimeout(() => {
      settle(readDepth(win.history.state));
      schedule();
    }, STUCK_MS);
    win.history.go(-steps);
  };

  const sync = () => {
    if (target !== null) return;
    const want = nav.depth();
    if (want < at) {
      unwind(at - want);
      return;
    }
    while (at < want) win.history.pushState({ [KEY]: ++at }, "");
  };

  // Aynı dokunuştaki değişiklikler (panel kapanır + ekran açılır) tek adımda eşitlenir.
  const schedule = () => {
    scheduled ??= setTimeout(() => {
      scheduled = null;
      sync();
    }, 0);
  };

  const onPop = (event: PopStateEvent) => {
    const depth = readDepth(event.state);
    if (target !== null) {
      // Daha erken başlamış başka bir geri gidişin olayı olabilir: hedefe varana kadar beklenir.
      at = depth;
      if (depth > target) return;
      settle(depth);
      schedule();
      return;
    }
    // Silinen kayıt kadar geri: henüz geçmişe yazılmamış bir adım (aynı anda açılan ekran) sayılmaz.
    const steps = Math.min(at - depth, nav.depth());
    at = depth;
    for (let i = 0; i < steps; i++) nav.back();
    // İleri tuşu desteklenmez: eşitleme geçmişi bulunulan ekrana geri getirir.
    schedule();
  };

  win.addEventListener("popstate", onPop);
  const unsubscribe = nav.subscribe(schedule);
  // Sayfa yenilendiyse uygulama ana ekrandan başlar: önceki açılışın kayıtları önce geri alınır.
  if (at > 0) unwind(at);
  else schedule();
  return () => {
    win.removeEventListener("popstate", onPop);
    unsubscribe();
    if (scheduled !== null) clearTimeout(scheduled);
    if (stuck !== null) clearTimeout(stuck);
  };
}
