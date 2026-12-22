import { describe, expect, it } from "vitest";
import { DEFAULT_VOICE_PREFS, base64ToBytes, bytesToBase64, loadVoicePrefs, micFailure, micHelpPlatform, normalizeMime, pickMime, saveVoicePrefs } from "./voice";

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
