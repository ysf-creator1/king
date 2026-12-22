/**
 * Yeni sürüm: service worker yeni dosyaları arka planda indirir. Sayfa yalnız kullanıcı ana
 * ekrandayken, açık panel ve bekleyen davet yokken yenilenir; oyun sırasında asla. Eskiden yeni
 * sürüm ancak uygulamanın ikinci açılışında görünüyordu.
 */

/** Uygulama yeniden öne gelince yeni sürüm en sık bu aralıkla sorulur. */
export const UPDATE_CHECK_MS = 30 * 60_000;
/**
 * Ana ekranda bu kadar boş durunca yenilenir. Beklemeden yenilenirse ekran değişiminin geçmiş
 * düzeltmesi (nav/history.ts) aynı anda çalışır ve tarayıcı yenilemeyi iptal eder.
 */
export const SETTLE_MS = 400;

export interface UpdateEnvironment {
  /** Yeni sürümün yüklenmesi kimseyi kesmez mi (ana ekranda, boşta). */
  isIdle(): boolean;
  /** Ekran, panel ya da davet değişince haber verir. */
  subscribe(listener: () => void): () => void;
  reload(): void;
  now?(): number;
  /** Service worker'ı kaydeder (testte taklit). */
  register(): Promise<Pick<ServiceWorkerRegistration, "update">>;
  readonly container: Pick<ServiceWorkerContainer, "controller" | "addEventListener" | "removeEventListener">;
}

/** Hep açık duran sekme (bilgisayar) yeni sürümü bu aralıkla da sorar. */
export const UPDATE_POLL_MS = 60 * 60_000;

let checkNow: (() => void) | null = null;

/**
 * Yeni sürümü hemen sor (sunucu "eski sürüm" dediğinde): bulunursa ana ekranda boştayken yüklenir.
 * Service worker yoksa bir şey yapmaz.
 */
export function checkForUpdateNow(): void {
  checkNow?.();
}

export function attachUpdates(env: UpdateEnvironment, doc: Document = document): () => void {
  const now = env.now ?? Date.now;
  let registration: Pick<ServiceWorkerRegistration, "update"> | null = null;
  let checkedAt = now();
  // İlk kurulumda sayfa zaten güncel; yalnız denetleyici *değişince* yenilenir.
  let controlled = env.container.controller !== null;
  let ready = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const apply = () => {
    if (!ready) return;
    if (!env.isIdle()) {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      return;
    }
    timer ??= setTimeout(() => {
      timer = null;
      env.reload();
    }, SETTLE_MS);
  };
  const onController = () => {
    if (controlled) ready = true;
    controlled = true;
    apply();
  };
  const onVisible = () => {
    if (doc.visibilityState !== "visible" || registration === null || navigator.onLine === false) return;
    if (now() - checkedAt < UPDATE_CHECK_MS) return;
    checkedAt = now();
    registration.update().catch(() => undefined);
  };

  const update = () => {
    if (registration === null || navigator.onLine === false) return;
    checkedAt = now();
    registration.update().catch(() => undefined);
  };
  checkNow = update;
  const poll = setInterval(() => {
    if (doc.visibilityState === "visible") update();
  }, UPDATE_POLL_MS);

  env.container.addEventListener("controllerchange", onController);
  doc.addEventListener("visibilitychange", onVisible);
  const unsubscribe = env.subscribe(apply);
  env.register().then(
    (value) => {
      registration = value;
    },
    () => undefined, // Gizli pencere gibi: uygulama service worker olmadan da çalışır.
  );
  return () => {
    env.container.removeEventListener("controllerchange", onController);
    doc.removeEventListener("visibilitychange", onVisible);
    unsubscribe();
    clearInterval(poll);
    if (checkNow === update) checkNow = null;
    if (timer !== null) clearTimeout(timer);
  };
}

/** Yayındaki sürümde tarayıcının service worker'ı; geliştirmede ve testte yok. */
export function browserServiceWorker(): Pick<UpdateEnvironment, "register" | "container" | "reload"> | null {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return null;
  const base = import.meta.env.BASE_URL;
  const container = navigator.serviceWorker;
  return {
    container,
    reload: () => location.reload(),
    register: async () => {
      // Kurulum dosyaları indirir: önce sayfa açılsın.
      if (document.readyState !== "complete") {
        await new Promise((resolve) => window.addEventListener("load", resolve, { once: true }));
      }
      return container.register(`${base}sw.js`, { scope: base });
    },
  };
}
