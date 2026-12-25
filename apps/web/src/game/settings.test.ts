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
    expect(normalizeSettings({ tileShapes: false, tavlaConfirm: false, shapesDefaultOn: true })).toMatchObject({ tileShapes: false, tavlaConfirm: false });
    expect(normalizeSettings({ tileShapes: "x" })).toMatchObject({ tileShapes: true, tavlaConfirm: false });
  });

  it("tavla tahtası: kullanıcının seçtiği varsayılanlar; bozuk değer varsayılana döner", () => {
    const defaults = { tavlaSkin: "walnut", tavlaDice: "throw", tavlaMoves: "oneTap", tavlaTargets: "both", tavlaNames: true };
    expect(normalizeSettings({})).toMatchObject(defaults);
    expect(normalizeSettings({ tavlaSkin: "x", tavlaDice: 1, tavlaMoves: null, tavlaTargets: "", tavlaNames: "x" })).toMatchObject(defaults);
  });

  it("taş şekli varsayılan açık: eski kayıttaki 'kapalı' bir kez açılır, sonra seçim korunur", () => {
    expect(DEFAULT_SETTINGS.tileShapes).toBe(true);
    expect(normalizeSettings({ tileShapes: false }).tileShapes).toBe(true);
    const storage = new Map<string, string>();
    const fake = { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v) } as unknown as Storage;
    saveSettings({ ...DEFAULT_SETTINGS, tileShapes: false }, fake);
    expect(loadSettings(fake).tileShapes).toBe(false);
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
      cardSize: "large",
      tileShapes: true,
      tavlaConfirm: true,
      tavlaSkin: "tile",
      tavlaDice: "cup",
      tavlaMoves: "slide",
      tavlaTargets: "glow",
      tavlaNames: false,
      animSpeed: 9,
      infoTexts: true,
      yuzBirWarn: false,
      dayi: false,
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

  it("kart boyu: varsayılan Normal, bilinmeyen değer Normal'e döner", () => {
    expect(normalizeSettings({}).cardSize).toBe("normal");
    expect(normalizeSettings({ cardSize: "large" }).cardSize).toBe("large");
    expect(normalizeSettings({ cardSize: "huge" }).cardSize).toBe("normal");
  });
});
