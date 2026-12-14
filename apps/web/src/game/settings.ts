/** Küçük ayarlar localStorage'da (SPEC §2). Ayarlar ekranı M6'da; şimdilik varsayılanlar. */
export type GameSpeed = "normal" | "fast" | "instant";

export interface Settings {
  readonly speed: GameSpeed;
  /** Kart tek dokunuşla oynansın (kapalıysa: dokun-seç, sonra tekrar dokun). */
  readonly oneTapPlay: boolean;
}

export const DEFAULT_SETTINGS: Settings = { speed: "normal", oneTapPlay: false };

const KEY = "king.settings";

export function loadSettings(storage: Storage | undefined = globalThis.localStorage): Settings {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      speed: parsed.speed === "fast" || parsed.speed === "instant" ? parsed.speed : "normal",
      oneTapPlay: parsed.oneTapPlay === true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: Settings, storage: Storage | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Depolama kapalıysa ayar yalnız bu oturumda geçerli kalır.
  }
}

/** Zamanlamalar (ms). Rakip hamlesi 400–900 ms gecikmeyle gelir (docs/AI.md §2). */
export interface Timing {
  readonly botMin: number;
  readonly botMax: number;
  /** Tamamlanan elin yerde kalma süresi, toplanmadan önce. */
  readonly trickHold: number;
}

export function timingFor(speed: GameSpeed): Timing {
  switch (speed) {
    case "instant":
      return { botMin: 0, botMax: 0, trickHold: 0 };
    case "fast":
      return { botMin: 200, botMax: 350, trickHold: 450 };
    default:
      return { botMin: 450, botMax: 900, trickHold: 1000 };
  }
}
