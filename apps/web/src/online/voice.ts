/**
 * Bas-konuş sesli mesaj: kayıt (MediaRecorder) ve çalma (tek paylaşılan <audio>).
 *
 * - Ses yalnız çevrimiçi masada, sunucu üzerinden odadaki öbür oyunculara gider; saklanmaz.
 * - Çalma için Web Audio yerine <audio> kullanılır: iPhone'da sessiz tuşu açıkken Web Audio susar.
 *   iOS bir ses öğesinin kendiliğinden çalmasına ancak kullanıcı bir kez dokunduktan sonra izin
 *   verir: sohbet açılırken (`unlock`) aynı öğe sessiz bir parçayla bir kez çalınır.
 * - Mikrofon yalnız kayıt sırasında açıktır; kayıt bitince bırakılır (turuncu nokta yanık kalmasın).
 */
import { VOICE_MAX_AUDIO_CHARS, VOICE_MAX_MS } from "@king/protocol";

const STORAGE_KEY = "king.voice";

export interface VoicePrefs {
  /** Sesli sohbet açık: gelen mesajlar kendiliğinden çalar. */
  readonly on: boolean;
  /** Mikrofon kullanılabilir (kapalıysa yalnız dinlenir). */
  readonly mic: boolean;
}

export const DEFAULT_VOICE_PREFS: VoicePrefs = { on: false, mic: true };

export function loadVoicePrefs(storage: Storage | undefined = globalThis.localStorage): VoicePrefs {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_VOICE_PREFS;
    const v = JSON.parse(raw) as Partial<VoicePrefs>;
    return { on: v.on === true, mic: v.mic !== false };
  } catch {
    return DEFAULT_VOICE_PREFS;
  }
}

export function saveVoicePrefs(prefs: VoicePrefs, storage: Storage | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Kaydedilemese de bu oturumda çalışır.
  }
}

/** Kayıt biçimi: her tarayıcının çalabildiği mp4/AAC önce, yoksa webm/Opus. */
const MIME_CHOICES = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];

export function pickMime(isSupported: (mime: string) => boolean): string | null {
  return MIME_CHOICES.find((m) => isSupported(m)) ?? null;
}

export function canRecord(): boolean {
  return typeof MediaRecorder !== "undefined" && typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia !== undefined;
}

/** Protokolün kabul ettiği yazım: "audio/webm;codecs=opus" (boşluksuz, küçük harf). */
export function normalizeMime(mime: string): string {
  return mime.toLowerCase().replace(/\s+/g, "");
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export interface RecordedClip {
  readonly audio: string;
  readonly mime: string;
  readonly ms: number;
}

/** Bu kadar kısa kayıt gönderilmez (yanlışlıkla dokunma). */
export const MIN_CLIP_MS = 400;

export type RecordResult = RecordedClip | "short" | "cancelled" | "tooBig" | "failed";

/** Tek bir kayıt. `start` mikrofon izni ister; `finish` ya da `cancel` mikrofonu bırakır. */
export class VoiceRecorder {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;
  private done: Promise<RecordResult> | null = null;
  private cancelled = false;

  constructor(private readonly onAutoStop: () => void = () => {}) {}

  /** İzin verilmezse ya da kayıt başlatılamazsa hata fırlatır (`NotAllowedError`...). */
  async start(): Promise<void> {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (this.cancelled) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.stream = stream;
    const supported = (m: string) => typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(m);
    let mime = pickMime(supported);
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32_000 });
    } catch {
      // Bazı Safari sürümleri biçim ya da hız seçeneğini kabul etmez: seçeneksiz dene.
      try {
        mime = null;
        recorder = new MediaRecorder(stream);
      } catch (e) {
        this.release();
        throw e;
      }
    }
    this.recorder = recorder;
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    this.done = new Promise<RecordResult>((resolve) => {
      recorder.onstop = () => {
        const ms = performance.now() - this.startedAt;
        this.release();
        if (this.cancelled) return resolve("cancelled");
        if (ms < MIN_CLIP_MS) return resolve("short");
        const type = normalizeMime(recorder.mimeType || mime || "audio/webm");
        const blob = new Blob(this.chunks, { type });
        void blob
          .arrayBuffer()
          .then((buffer) => {
            const audio = bytesToBase64(new Uint8Array(buffer));
            resolve(audio.length > VOICE_MAX_AUDIO_CHARS ? "tooBig" : { audio, mime: type, ms: Math.min(ms, VOICE_MAX_MS) });
          })
          .catch(() => resolve("failed"));
      };
      recorder.onerror = () => {
        this.release();
        resolve("failed");
      };
    });
    this.startedAt = performance.now();
    try {
      recorder.start();
    } catch (e) {
      this.release();
      throw e;
    }
    this.stopTimer = setTimeout(() => {
      this.stopTimer = null;
      this.onAutoStop();
    }, VOICE_MAX_MS);
  }

  /** Kayıt başladığından beri geçen süre (ms). */
  get elapsed(): number {
    return this.recorder ? performance.now() - this.startedAt : 0;
  }

  /** Kaydı bitirir ve sonucu verir. */
  finish(): Promise<RecordResult> {
    if (this.stopTimer !== null) clearTimeout(this.stopTimer);
    this.stopTimer = null;
    if (!this.recorder || !this.done) {
      this.cancelled = true;
      this.release();
      return Promise.resolve("short");
    }
    if (this.recorder.state !== "inactive") this.recorder.stop();
    return this.done;
  }

  cancel(): void {
    this.cancelled = true;
    void this.finish();
  }

  private release(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }
}

/** İzin isteğinin sonucu. `blocked`: tarayıcı bu site için bir daha sormuyor. */
export type MicResult = "ok" | "denied" | "blocked" | "missing" | "unsupported" | "failed";

/** Son mikrofon hatasının adı (NotAllowedError, NotSupportedError...): panelde küçük yazıyla gösterilir (teşhis). */
let lastMicError: string | null = null;
export const micErrorName = (): string | null => lastMicError;

/** Hata adından sonuç: yalnız gerçek izin reddi "denied"; kaydedici kurulamadıysa "failed" (izin sorunu değil). */
export function micFailure(name: string): "denied" | "missing" | "failed" {
  if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") return "denied";
  if (name === "NotFoundError" || name === "NotReadableError" || name === "OverconstrainedError" || name === "AbortError") return "missing";
  return "failed";
}

const errorName = (e: unknown): string => (e instanceof Error || (typeof e === "object" && e !== null && "name" in e) ? String((e as { name: unknown }).name) : String(e));

async function micPermissionState(): Promise<PermissionState | null> {
  try {
    const status = await navigator.permissions?.query({ name: "microphone" as PermissionName });
    return status?.state ?? null;
  } catch {
    return null;
  }
}

/**
 * Mikrofon iznini ister (sohbet açılırken, dokunuşun içinde); kayıt yapmadan bırakır.
 * Tarayıcı izin penceresini burada gösterir; ayrıca bir ayar gerekmez.
 */
export async function requestMicrophone(): Promise<MicResult> {
  if (!canRecord()) return "unsupported";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    lastMicError = null;
    return "ok";
  } catch (e) {
    const name = errorName(e);
    lastMicError = name;
    const kind = micFailure(name);
    if (kind !== "denied") return kind;
    // Pencere kapatıldıysa yeniden sorulabilir; tarayıcı kalıcı reddettiyse durum "denied" olur.
    return (await micPermissionState()) === "denied" ? "blocked" : "denied";
  }
}

/** Kalıcı engelde gösterilecek yol tarifi hangi cihaz için. */
export function micHelpPlatform(ua: string = typeof navigator === "undefined" ? "" : navigator.userAgent): "ios" | "android" | "safariMac" | "desktop" {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== "undefined" && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|Firefox|OPR/.test(ua)) return "safariMac";
  return "desktop";
}

/** 0,1 sn sessiz WAV: ses öğesinin kilidini açmak için. */
function silentWav(): string {
  const samples = 800;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, "data");
  view.setUint32(40, samples, true);
  bytes.fill(128, 44);
  return `data:audio/wav;base64,${bytesToBase64(bytes)}`;
}

export interface PlayableClip {
  readonly id: number;
  readonly seat: number;
  readonly audio: string;
  readonly mime: string;
}

/**
 * Gelen mesajları sırayla çalar. `onChange` o an çalan mesajı (yoksa null) bildirir.
 * Aynı anda tek ses: sıradaki, öncekinin bitmesini bekler (en çok 4 mesaj bekler, fazlası düşer).
 */
export class VoicePlayer {
  private readonly audio: HTMLAudioElement | null;
  private readonly queue: PlayableClip[] = [];
  private current: PlayableClip | null = null;
  private url: string | null = null;

  constructor(
    private readonly onChange: (clip: PlayableClip | null) => void,
    private readonly onError: () => void = () => {},
  ) {
    this.audio = typeof Audio === "undefined" ? null : new Audio();
    if (this.audio) {
      this.audio.preload = "auto";
      this.audio.onended = () => this.next();
      this.audio.onerror = () => {
        if (this.current) this.onError();
        this.next();
      };
    }
  }

  /** Kullanıcı dokunuşunun içinde çağrılmalı (iOS kendiliğinden çalmaya ancak böyle izin verir). */
  unlock(): void {
    if (!this.audio || this.current) return;
    this.audio.src = silentWav();
    this.audio.play().catch(() => {});
  }

  enqueue(clip: PlayableClip): void {
    if (this.queue.length >= 4) return;
    this.queue.push(clip);
    if (!this.current) this.next();
  }

  /** Çalanı keser, sıradakine geçer. */
  skip(): void {
    this.audio?.pause();
    this.next();
  }

  stop(): void {
    this.queue.length = 0;
    this.audio?.pause();
    this.setCurrent(null);
  }

  private next(): void {
    const clip = this.queue.shift() ?? null;
    this.setCurrent(clip);
    if (!clip || !this.audio) return;
    try {
      const blob = new Blob([base64ToBytes(clip.audio)], { type: clip.mime });
      this.url = URL.createObjectURL(blob);
      this.audio.src = this.url;
      this.audio.play().catch(() => {
        this.onError();
        this.next();
      });
    } catch {
      this.onError();
      this.next();
    }
  }

  private setCurrent(clip: PlayableClip | null): void {
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
    this.current = clip;
    this.onChange(clip);
  }
}
