/**
 * Notları sunucuya gönderir ve cevaplarını sorar (apps/server/src/feedback.ts). Yalnız not varken ağa çıkar:
 * hiç not yazmamış telefon hiçbir istek atmaz. Gönderilemeyen not telefonda bekler, sonraki fırsatta gider.
 */
import { serverUrl } from "../online/config";
import { usageEndpoint } from "../usage/track";
import { createOutbox, type NotePayload, type Outbox } from "./outbox";
import { feedbackStore, type FeedbackNote, type FeedbackState, type ServerNote } from "./store";

const OWNER_KEY = "king.feedback.owner";
const RETRY_MS = 60_000;
/** Uygulama önde kaldıkça haber bu aralıkla sorulur. */
const ASK_MS = 5 * 60_000;

export interface SyncDeps {
  /** …/api/not; null: sunucu ayarlı değil. */
  readonly endpoint: string | null;
  readonly store: { getState(): FeedbackState };
  readonly outbox: Outbox;
  readonly owner: () => string;
  readonly version: () => string;
  readonly online: () => boolean;
  readonly post: (url: string, body: unknown) => Promise<{ status: number; json(): Promise<unknown> }>;
}

function wire(note: FeedbackNote, payload: NotePayload | null, owner: string, version: string): Record<string, unknown> {
  return {
    id: note.id,
    sahip: owner,
    tur: note.kind,
    yer: note.where,
    metin: note.text,
    ad: payload?.name ?? "",
    surum: version,
    ...(payload?.voice ? { ses: { veri: payload.voice.data, tip: payload.voice.mime.split(";")[0] }, sesMs: note.voiceMs } : {}),
    ...(payload?.photo ? { foto: { veri: payload.photo, tip: "image/jpeg" } } : {}),
    ...(payload?.table !== undefined ? { masa: payload.table } : {}),
  };
}

export interface FeedbackSync {
  /** Bekleyenleri sırayla gönderir. */
  send(): Promise<void>;
  /** Gönderilmiş notların durumunu sorar. */
  ask(): Promise<void>;
}

export function createSync(deps: SyncDeps): FeedbackSync {
  let sending: Promise<void> | null = null;
  const queued = () => deps.store.getState().notes.filter((n) => n.status === "queued");
  const sendAll = async (endpoint: string) => {
    const tried = new Set<string>();
    // Gönderirken yazılan yeni not da bu turda gider.
    for (let note = queued().at(-1); note; note = queued().findLast((n) => !tried.has(n.id))) {
      tried.add(note.id);
      const payload = await deps.outbox.get(note.id);
      // Ses ya da görüntüsü kaybolmuş (depolama silinmiş) ve yazısı da yok: gönderilecek bir şey kalmadı.
      if (note.text === "" && !payload?.voice && !payload?.photo) {
        deps.store.getState().setStatus(note.id, "failed");
        continue;
      }
      let status: number;
      try {
        status = (await deps.post(endpoint, wire(note, payload, deps.owner(), deps.version()))).status;
      } catch {
        return;
      }
      if (status === 200) deps.store.getState().setStatus(note.id, "sent");
      else if (status === 400 || status === 409 || status === 413) deps.store.getState().setStatus(note.id, "failed");
      else return;
      await deps.outbox.remove(note.id);
    }
  };
  return {
    send() {
      if (!deps.endpoint || !deps.online() || queued().length === 0) return sending ?? Promise.resolve();
      return (sending ??= sendAll(deps.endpoint).finally(() => (sending = null)));
    },
    async ask() {
      if (!deps.endpoint || !deps.online()) return;
      if (!deps.store.getState().notes.some((n) => n.status !== "queued" && n.status !== "failed")) return;
      try {
        const res = await deps.post(`${deps.endpoint}/benim`, { sahip: deps.owner() });
        if (res.status !== 200) return;
        const { notlar } = (await res.json()) as { notlar?: unknown };
        if (Array.isArray(notlar)) deps.store.getState().merge(notlar as ServerNote[]);
      } catch {
        /* sonraki sefere */
      }
    },
  };
}

let memoryOwner = "";
/** Telefonun gizli kodu: notların cevabı yalnız bu kodla okunur. */
function ownerCode(): string {
  try {
    const saved = localStorage.getItem(OWNER_KEY);
    if (saved && /^[0-9a-f]{32}$/.test(saved)) return saved;
  } catch {
    /* depolama kapalı */
  }
  memoryOwner ||= [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  try {
    localStorage.setItem(OWNER_KEY, memoryOwner);
  } catch {
    /* yalnız bu oturumda */
  }
  return memoryOwner;
}

declare const __BUILD__: string;

const outbox = createOutbox();
let app: FeedbackSync | null = null;
function appSync(): FeedbackSync {
  return (app ??= createSync({
    endpoint: usageEndpoint(serverUrl())?.replace(/\/olay$/, "/not") ?? null,
    store: feedbackStore,
    outbox,
    owner: ownerCode,
    version: () => `${typeof __BUILD__ === "string" ? __BUILD__ : "dev"} · ${window.innerWidth}x${window.innerHeight}`,
    online: () => navigator.onLine !== false,
    // Düz metin gövde: GitHub Pages'ten sunucuya CORS ön isteği olmadan gider.
    post: (url, body) => fetch(url, { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "text/plain" } }),
  }));
}

/** Notu telefona yazar ve hemen göndermeyi dener. */
export async function submitNote(note: Omit<FeedbackNote, "id" | "at" | "status">, payload: NotePayload): Promise<void> {
  const id = feedbackStore.getState().add(note);
  await outbox.put(id, payload);
  await appSync().send();
}

/** Uygulama açıkken: açılışta, öne gelince, internet gelince gönderir ve haber sorar. */
export function attachFeedbackSync(): () => void {
  let asked = -Infinity;
  const tick = () => {
    if (document.visibilityState === "hidden") return;
    void appSync().send();
    if (Date.now() - asked < ASK_MS) return;
    asked = Date.now();
    void appSync().ask();
  };
  const first = setTimeout(tick, 1500);
  const timer = setInterval(tick, RETRY_MS);
  window.addEventListener("online", tick);
  document.addEventListener("visibilitychange", tick);
  return () => {
    clearTimeout(first);
    clearInterval(timer);
    window.removeEventListener("online", tick);
    document.removeEventListener("visibilitychange", tick);
  };
}
