/**
 * Süren oyunun kaydı: tek bir yuva, eşzamanlı yazılır.
 *
 * Neden IndexedDB değil: IndexedDB yazması eşzamansızdır; oyuncu hamleden hemen sonra uygulamayı
 * kapatır ya da sayfayı yenilerse işlem yarıda kalır ve oyun bir hamle geriden açılır (e2e testi
 * bunu yakaladı). Kayıt küçük (≈5 KB), localStorage'a her hamlede eşzamanlı yazmak ucuz ve güvenli.
 * Büyüyen veriler (M5 hesap geçmişi) IndexedDB'de tutulur (bkz. storage.ts).
 */
export interface SaveSlot {
  load(): unknown;
  save(value: unknown): void;
  clear(): void;
}

export function localStorageSlot(key: string, storage: Storage): SaveSlot {
  return {
    load() {
      try {
        const raw = storage.getItem(key);
        return raw === null ? undefined : (JSON.parse(raw) as unknown);
      } catch (error) {
        console.warn("Kayıt okunamadı", error);
        return undefined;
      }
    },
    save(value) {
      try {
        storage.setItem(key, JSON.stringify(value));
      } catch (error) {
        // Kota dolu ya da depolama kapalı: oyun sürer, yalnız kaydedilemez.
        console.warn("Kayıt yazılamadı", error);
      }
    },
    clear() {
      try {
        storage.removeItem(key);
      } catch {
        // Depolama kapalıysa silinecek bir şey de yoktur.
      }
    },
  };
}

export function memorySlot(): SaveSlot {
  let data: string | undefined;
  return {
    load: () => (data === undefined ? undefined : (JSON.parse(data) as unknown)),
    save: (value) => {
      data = JSON.stringify(value);
    },
    clear: () => {
      data = undefined;
    },
  };
}

export const SAVE_KEY = "king.currentGame";

/** Ortamdaki en iyi yuva: localStorage, yoksa bellek. */
export function defaultSlot(): SaveSlot {
  try {
    if (typeof localStorage !== "undefined") return localStorageSlot(SAVE_KEY, localStorage);
  } catch {
    // Bazı tarayıcılarda localStorage'a erişmek bile hata verir (gizli sekme kısıtları).
  }
  return memorySlot();
}
