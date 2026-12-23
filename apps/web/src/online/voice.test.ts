import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_VOICE_PREFS, VoiceRecorder, base64ToBytes, bytesToBase64, errorLabel, loadVoicePrefs, micFailure, micHelpPlatform, normalizeMime, pickMime, requestMicrophone, saveVoicePrefs } from "./voice";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, v),
  };
}

describe("sesli mesaj yardımcıları", () => {
  it("her tarayıcının çalabildiği mp4'ü önce seçer, yoksa webm/opus", () => {
    expect(pickMime(() => true)).toBe("audio/mp4;codecs=mp4a.40.2");
    expect(pickMime((m) => m.startsWith("audio/webm"))).toBe("audio/webm;codecs=opus");
    expect(pickMime(() => false)).toBeNull();
  });

  it("biçim yazımını protokolün beklediği hâle getirir", () => {
    expect(normalizeMime("audio/webm; codecs=opus")).toBe("audio/webm;codecs=opus");
    expect(normalizeMime("Audio/MP4")).toBe("audio/mp4");
  });

  it("base64 gidiş-dönüş bozulmaz (büyük veri dahil)", () => {
    const bytes = new Uint8Array(100_000).map((_, i) => (i * 37) % 256);
    const back = base64ToBytes(bytesToBase64(bytes));
    expect(back).toEqual(bytes);
  });

  it("ayar varsayılanda kapalı; kaydedilir ve bozuk kayıt varsayılana döner", () => {
    const storage = memoryStorage();
    expect(loadVoicePrefs(storage)).toEqual(DEFAULT_VOICE_PREFS);
    expect(DEFAULT_VOICE_PREFS.on).toBe(false);
    saveVoicePrefs({ on: true, mic: false }, storage);
    expect(loadVoicePrefs(storage)).toEqual({ on: true, mic: false });
    storage.setItem("king.voice", "{bozuk");
    expect(loadVoicePrefs(storage)).toEqual(DEFAULT_VOICE_PREFS);
  });

  it("kalıcı mikrofon engelinde cihaza göre yol tarifi seçer", () => {
    expect(micHelpPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe("ios");
    expect(micHelpPlatform("Mozilla/5.0 (Linux; Android 14; Pixel 8)")).toBe("android");
    expect(micHelpPlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("desktop");
    expect(micHelpPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15")).toBe("safariMac");
    expect(micHelpPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36")).toBe("desktop");
  });
});

describe("mikrofon hatası", () => {
  it("yalnız izin reddi 'denied'; kaydedici kurulamazsa 'failed' (izin sorunu sanılmasın)", () => {
    expect(micFailure("NotAllowedError")).toBe("denied");
    expect(micFailure("NotFoundError")).toBe("missing");
    expect(micFailure("NotSupportedError")).toBe("failed");
    expect(micFailure("TypeError")).toBe("failed");
  });
});

describe("kaydedici (iPhone InvalidStateError)", () => {
  class FakeTrack extends EventTarget {
    readyState: "live" | "ended" = "live";
    muted = false;
    stopped = false;
    stop() {
      this.stopped = true;
      this.readyState = "ended";
    }
  }
  const streams: FakeTrack[] = [];
  let failStarts = 0;
  let startArgs: (number | undefined)[] = [];

  class FakeRecorder {
    static isTypeSupported = (m: string) => m === "audio/mp4";
    state: "inactive" | "recording" = "inactive";
    mimeType = "audio/mp4";
    ondataavailable: ((e: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(_stream: unknown, _opts?: unknown) {}
    start(slice?: number) {
      startArgs.push(slice);
      if (failStarts > 0) {
        failStarts--;
        throw new DOMException("The MediaRecorder is not active", "InvalidStateError");
      }
      this.state = "recording";
    }
    stop() {
      this.state = "inactive";
      this.ondataavailable?.({ data: new Blob([new Uint8Array([1, 2, 3])]) });
      this.onstop?.();
    }
  }

  function install() {
    streams.length = 0;
    startArgs = [];
    vi.stubGlobal("MediaRecorder", FakeRecorder);
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: () => {
          const track = new FakeTrack();
          streams.push(track);
          return Promise.resolve({ getTracks: () => [track], getAudioTracks: () => [track] });
        },
      },
    });
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("ilk başlatma InvalidStateError atarsa akışı bırakıp seçeneksiz, parça parça bir kez daha dener", async () => {
    install();
    failStarts = 1;
    const rec = new VoiceRecorder();
    await rec.start();
    expect(startArgs).toEqual([undefined, 1000]);
    expect(streams).toHaveLength(2);
    expect(streams[0]!.stopped).toBe(true);
    expect(streams[1]!.stopped).toBe(false);
    expect(rec.failedStep).toBeNull();
    rec.cancel();
    expect(streams[1]!.stopped).toBe(true);
  });

  it("iki deneme de olmazsa hatayı ve kaldığı adımı bildirir, mikrofonu açık bırakmaz", async () => {
    install();
    failStarts = 2;
    const rec = new VoiceRecorder();
    await expect(rec.start()).rejects.toMatchObject({ name: "InvalidStateError" });
    expect(rec.failedStep).toBe("baslat");
    expect(streams.every((t) => t.stopped)).toBe(true);
  });

  it("izin reddinde yeniden denemez", async () => {
    install();
    let calls = 0;
    (navigator.mediaDevices as { getUserMedia: () => Promise<unknown> }).getUserMedia = () => {
      calls++;
      return Promise.reject(new DOMException("hayır", "NotAllowedError"));
    };
    const rec = new VoiceRecorder();
    await expect(rec.start()).rejects.toMatchObject({ name: "NotAllowedError" });
    expect(calls).toBe(1);
    expect(rec.failedStep).toBe("izin");
  });

  it("Safari ses oturumu: kayıtta play-and-record, mikrofon bırakılınca eski tür (ambient kayda izin vermez)", async () => {
    install();
    const session = { type: "ambient" };
    Object.defineProperty(navigator, "audioSession", { configurable: true, value: session });
    try {
      const rec = new VoiceRecorder();
      await rec.start();
      expect(session.type).toBe("play-and-record");
      rec.cancel();
      expect(session.type).toBe("ambient");

      failStarts = 2;
      await expect(new VoiceRecorder().start()).rejects.toMatchObject({ name: "InvalidStateError" });
      expect(session.type).toBe("ambient");

      await expect(requestMicrophone()).resolves.toBe("ok");
      expect(session.type).toBe("ambient");
    } finally {
      delete (navigator as { audioSession?: unknown }).audioSession;
    }
  });

  it("hata yazısı ad ve iletiyi birlikte verir", () => {
    expect(errorLabel(new DOMException("The MediaRecorder is not active", "InvalidStateError"))).toBe("InvalidStateError: The MediaRecorder is not active");
    expect(errorLabel({ name: "X" })).toBe("X");
  });
});
