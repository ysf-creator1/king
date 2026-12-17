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

  it("M2–M5 kaydındaki oneTapPlay, playStyle'a çevrilir", () => {
    expect(normalizeSettings({ speed: "instant", oneTapPlay: true })).toMatchObject({ speed: "instant", playStyle: "oneTap" });
    expect(normalizeSettings({ oneTapPlay: false }).playStyle).toBe("tap");
    expect(normalizeSettings({ oneTapPlay: true, playStyle: "drag" }).playStyle).toBe("drag");
  });

  it("kaydedilen ayar aynen geri okunur", () => {
    const st = memoryStorage();
    const all = {
      speed: "fast",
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
    } as const;
    saveSettings(all, st);
    expect(loadSettings(st)).toEqual(all);
  });
});
