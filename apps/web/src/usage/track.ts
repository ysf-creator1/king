/**
 * İsimsiz kullanım kayıtları (haftalık/aylık rapor için; sunucu: apps/server/src/usage.ts).
 *
 * Ad, hesap ya da oyun içeriği yok: rastgele bir cihaz kodu, olayın türü ve birkaç kısa değer. Olaylar telefonda
 * birikir (`king.usage`) ve yalnız internet varken, uygulama açılınca, arka plana geçince ya da kapanınca toplu
 * gönderilir. Oyun hiçbir zaman bunu beklemez; gönderilemeyen olay bir sonraki fırsata kalır.
 *
 * Geliştirmede, testlerde (otomatik tarayıcı), yerel adreste, `?debug` ile ve sunucu adresi ayarlı değilken kapalıdır:
 * hiçbir şey birikmez ve gönderilmez.
 */
import { serverUrl } from "../online/config";

export type UsageValue = string | number | boolean | undefined;
export type UsageData = Readonly<Record<string, UsageValue>>;

/** Telefonda bekleyen en çok olay; fazlası en eskiden düşer. */
export const MAX_QUEUE = 400;
/** Bir gönderimde en çok olay (sunucu sınırı 200). */
export const BATCH = 150;
const KEY = "king.usage";

export interface UsageEvent {
  readonly tur: string;
  /** Olayın anı (ms); sunucu makul değilse kendi saatini yazar. */
  readonly t: number;
  readonly [key: string]: UsageValue;
}

interface Saved {
  device: string;
  queue: UsageEvent[];
}

export interface TrackerDeps {
  /** Olayların gideceği adres (…/api/olay); null: kayıt kapalı. */
  readonly endpoint: string | null;
  readonly storage: Pick<Storage, "getItem" | "setItem"> | null;
  readonly now: () => number;
  /** Gövdeyi gönderir; tarayıcı kabul ettiyse true (kabul edilen olaylar kuyruktan silinir). */
  readonly send: (url: string, body: string) => boolean;
  readonly online: () => boolean;
  readonly randomHex: (bytes: number) => string;
}

export interface Tracker {
  readonly enabled: boolean;
  /** Bu tarayıcı oyunu ilk kez açtı (cihaz kodu şimdi oluştu). */
  readonly firstVisit: boolean;
  track(tur: string, data?: UsageData): void;
  /** İnternet varsa bekleyenleri gönderir. */
  flush(): void;
  /** Bekleyen olaylar (test ve hata ayıklama için). */
  pending(): readonly UsageEvent[];
}

const DISABLED: Tracker = { enabled: false, firstVisit: false, track() {}, flush() {}, pending: () => [] };

export function createTracker(deps: TrackerDeps): Tracker {
  if (!deps.endpoint || !deps.storage) return DISABLED;
  const { endpoint, storage } = deps;
  let saved: Saved = { device: "", queue: [] };
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? "null") as Partial<Saved> | null;
    if (raw && typeof raw.device === "string") saved.device = raw.device;
    if (raw && Array.isArray(raw.queue)) saved.queue = raw.queue.filter((e) => e && typeof e.tur === "string").slice(-MAX_QUEUE);
  } catch {
    saved = { device: "", queue: [] };
  }
  let firstVisit = false;
  if (!/^[0-9a-f]{12}$/.test(saved.device)) {
    saved.device = deps.randomHex(6);
    firstVisit = true;
  }
  const save = () => {
    try {
      storage.setItem(KEY, JSON.stringify(saved));
    } catch {
      /* depolama dolu: olaylar bellekte kalır */
    }
  };
  save();

  return {
    enabled: true,
    firstVisit,
    track(tur, data = {}) {
      const event: Record<string, UsageValue> = {};
      for (const [k, v] of Object.entries(data)) if (v !== undefined) event[k] = v;
      saved.queue.push({ ...event, tur, t: deps.now() });
      if (saved.queue.length > MAX_QUEUE) saved.queue.splice(0, saved.queue.length - MAX_QUEUE);
      save();
    },
    flush() {
      if (!deps.online()) return;
      while (saved.queue.length > 0) {
        const batch = saved.queue.slice(0, BATCH);
        const body = JSON.stringify({ cihaz: saved.device, olaylar: batch });
        if (!deps.send(endpoint, body)) break;
        saved.queue.splice(0, batch.length);
      }
      save();
    },
    pending: () => saved.queue,
  };
}

/** wss://alan/ws → https://alan/api/olay */
export function usageEndpoint(server: string | null): string | null {
  if (!server) return null;
  try {
    const url = new URL(server);
    url.protocol = url.protocol === "ws:" ? "http:" : "https:";
    url.pathname = "/api/olay";
    url.search = "";
    return url.toString();
  } catch {
    return null;
  }
}

function browserSend(url: string, body: string): boolean {
  try {
    // Düz metin gövde: GitHub Pages'ten sunucuya CORS ön isteği olmadan gider.
    if (navigator.sendBeacon?.(url, body)) return true;
  } catch {
    /* aşağıda dene */
  }
  try {
    void fetch(url, { method: "POST", body, keepalive: true, mode: "no-cors", headers: { "Content-Type": "text/plain" } }).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

/** Gerçek tarayıcıda, yayındaki sürümde mi (testler ve geliştirme raporu kirletmesin). */
function liveBrowser(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  if (import.meta.env.DEV || import.meta.env.MODE === "test" || navigator.webdriver) return false;
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === "file:") return false;
  return !/[?&]debug\b/.test(location.search);
}

let app: Tracker | null = null;

/** Uygulamanın kayıtçısı (kapalı ortamlarda hiçbir şey yapmaz). */
export function usage(): Tracker {
  if (app) return app;
  let storage: Storage | null;
  try {
    storage = liveBrowser() ? localStorage : null;
  } catch {
    storage = null;
  }
  app = createTracker({
    endpoint: storage ? usageEndpoint(serverUrl()) : null,
    storage,
    now: () => Date.now(),
    send: browserSend,
    online: () => navigator.onLine !== false,
    randomHex: (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join(""),
  });
  return app;
}

/** Kısayol: `usage().track(...)`. */
export const track = (tur: string, data?: UsageData): void => usage().track(tur, data);
