import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, loadSettings, normalizeSettings, saveSettings } from "./settings";

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

describe("ayarlar", () => {
  it("boş ya da bozuk kayıt varsayılana döner", () => {
    const st = memoryStorage();
    expect(loadSettings(st)).toEqual(DEFAULT_SETTINGS);
    st.setItem("king.settings", "{bozuk");
    expect(loadSettings(st)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ deck: "yok", speed: 3, sound: "evet" })).toEqual(DEFAULT_SETTINGS);
  });

  it("varsayılan deste Klasik (masa tasarımlarındaki kart yüzü)", () => {
    expect(DEFAULT_SETTINGS.deck).toBe("classic");
  });

  it("tur 4'ten önceki kayıtta eski varsayılan Dokun-seç, Tek dokunuşa geçer; sonrakinde seçim korunur", () => {
    expect(normalizeSettings({ playStyle: "tap" }).playStyle).toBe("oneTap");
    expect(normalizeSettings({ playStyle: "drag" }).playStyle).toBe("drag");
    expect(normalizeSettings({ playStyle: "tap", tileShapes: false }).playStyle).toBe("tap");
    expect(normalizeSettings({}).playStyle).toBe("oneTap");
  });

  it("taş şekli ve tavla onayı: açık ve kapalı korunur, bozuk değer varsayılana döner", () => {
    expect(normalizeSettings({ tileShapes: true, tavlaConfirm: true })).toMatchObject({ tileShapes: true, tavlaConfirm: true });
    expect(normalizeSettings({ tileShapes: false, tavlaConfirm: false })).toMatchObject({ tileShapes: false, tavlaConfirm: false });
    expect(normalizeSettings({ tileShapes: "x" })).toMatchObject({ tileShapes: false, tavlaConfirm: false });
  });

  it("M2–M5 kaydındaki oneTapPlay, playStyle'a çevrilir", () => {
    expect(normalizeSettings({ speed: "instant", oneTapPlay: true })).toMatchObject({ speed: "instant", playStyle: "oneTap" });
    expect(normalizeSettings({ oneTapPlay: false }).playStyle).toBe("oneTap");
    expect(normalizeSettings({ oneTapPlay: true, playStyle: "drag" }).playStyle).toBe("drag");
  });

  it("kaydedilen ayar aynen geri okunur", () => {
    const st = memoryStorage();
    const all = {
      speed: "normal",
      playStyle: "drag",
      deck: "tezhip",
      bigIndices: true,
      suitOrder: "HSDC",
      rankOrder: "asc",
      sound: false,
      vibration: false,
      reduceMotion: true,
      showOnline: false,
      textSize: "large",
      tileShapes: true,
      tavlaConfirm: true,
      animSpeed: 9,
      infoTexts: true,
      yuzBirWarn: false,
    } as const;
    saveSettings(all, st);
    expect(loadSettings(st)).toEqual(all);
  });

  it("hız: eski Hızlı 7 olur, geçersiz hız varsayılana döner; bilgi yazıları kapalı, 101 uyarısı açık gelir", () => {
    expect(normalizeSettings({ speed: "fast" })).toMatchObject({ speed: "normal", animSpeed: 7 });
    expect(normalizeSettings({ animSpeed: 11 }).animSpeed).toBe(4);
    expect(normalizeSettings({ animSpeed: 2.5 }).animSpeed).toBe(4);
    expect(normalizeSettings({ animSpeed: 1 }).animSpeed).toBe(1);
    expect(normalizeSettings({})).toMatchObject({ infoTexts: false, yuzBirWarn: true });
  });
});
