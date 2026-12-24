/**
 * Tasarım belirteçleri (docs/TASARIM.md §2). Değerler tek kaynak buradadır;
 * CSS değişkenleri `applyTokens()` ile bunlardan üretilir.
 */
export const color = {
  felt: "#0E3B2E",
  feltLight: "#1C6049",
  feltMid: "#11463A",
  feltDeep: "#0A2E23",
  panel: "#134736",
  plateBg: "rgba(0,0,0,0.30)",
  cream: "#F6F1E4",
  cardFace: "#FBF8EF",
  text: "#F3EFE4",
  textMuted: "#A9C2B5",
  textOnCream: "#1C1C1C",
  textOnCreamMuted: "#5B5B52",
  accent: "#E8B43C",
  onAccent: "#1B1405",
  /** Sıra kimde: plaka ve ıstaka çerçevesi, üstündeki üçgen. Altın değil: ahşabın kenarı ve düğmeler zaten altın. */
  turn: "#45B8FF",
  /** 101'de el açmaya yetince "Aç" düğmesi. */
  ready: "#6FE39B",
  suitRed: "#C0303A",
  suitBlack: "#1C1C1C",
  suitRedOnDark: "#F08A92",
  positive: "#8FE0B0",
  /** Tasarımda #F08A92; panel zemininde 4.42:1 kaldığı için 4.5:1 sınırını geçecek kadar açıldı (TASARIM.md §2). */
  negative: "#F29299",
  positiveOnCream: "#1E7A4C",
  negativeOnCream: "#B02A35",
  /** M4: "İyi" derecesi ve krem paneldeki altın başlıklar (altın #E8B43C kremde okunmaz). */
  warningOnCream: "#7A5600",
  trackerPlayed: "#24463A",
  /** Tasarımda #7E9A8D; çıkan kartın zemininde 3.4:1 kaldığı için açıldı (TASARIM.md §2, M4). */
  trackerPlayedText: "#9AB5A8",
  /** Oyunhane bölümleri, ikonun renklerinden: Kart = çuha, Taş = bordo, Tahta = ahşap, Kelime = lacivert (çini). */
  sectionCards: "#17694A",
  sectionTiles: "#841D34",
  sectionBoard: "#74421F",
  sectionWords: "#1F4E73",
  /** Bölüm renklerinin üstünde yardımcı metin. */
  textOnSection: "#E6E2D3",
  /** Menüdeki okey taşı simgesi. */
  tileBlue: "#1B5FB5",
  /** Okey taşında sarı: gerçek taştaki altın sarısı. Taş rakamı iri ve kalın (≥ 18 px), büyük yazı ölçütü 3:1. */
  tileYellow: "#B07800",
} as const;

export const font = {
  display: `"Fraunces", Georgia, "Times New Roman", serif`,
  body: `"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`,
} as const;

export const radius = { card: 9, chip: 999, panel: 14, sheet: 22, button: 12 } as const;

export const touchTarget = 44;

export const feltBackground =
  "radial-gradient(ellipse 120% 70% at 50% 40%, #23704A 0%, #175A3C 50%, #0B3526 100%)";

/**
 * Paylaşım görseli temaları (design/source/Paylas.dc.html, SPEC §6). Görsel <canvas> ile çizilir;
 * `track` ve `line` yarı saydam, gerisi düz renk (kontrast testi: tokens.test.ts).
 */
export const shareThemes = {
  felt: {
    bg: "#0E3B2E",
    fg: "#F3EFE4",
    muted: "#A9C2B5",
    panel: "#134736",
    track: "rgba(255,255,255,0.1)",
    line: "rgba(255,255,255,0.16)",
    accent: "#E8B43C",
    onAccent: "#1B1405",
    positive: "#8FE0B0",
    /** Tasarımda #F08A92; panelde 4.42:1 kaldığı için `color.negative` ile aynı. */
    negative: "#F29299",
  },
  night: {
    bg: "#14172B",
    fg: "#EEF0FA",
    muted: "#A6ACCB",
    panel: "#1E2340",
    track: "rgba(255,255,255,0.1)",
    line: "rgba(255,255,255,0.16)",
    accent: "#E8B43C",
    onAccent: "#1B1405",
    positive: "#8FE0B0",
    negative: "#F59AA2",
  },
  cream: {
    bg: "#F6F1E4",
    fg: "#1C1C1C",
    muted: "#5B5B52",
    panel: "#ECE4D0",
    track: "rgba(0,0,0,0.08)",
    line: "rgba(0,0,0,0.14)",
    accent: "#B8861B",
    onAccent: "#1B1405",
    /** Tasarımda #1E7A4C; krem panelde (#ECE4D0) 4.2:1 kaldığı için koyulaştırıldı. */
    positive: "#1B7246",
    negative: "#B02A35",
  },
} as const;

export type ShareThemeName = keyof typeof shareThemes;
export type ShareTheme = (typeof shareThemes)[ShareThemeName];

export type ColorToken = keyof typeof color;

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

/** Belirteçleri `--color-felt`, `--radius-card` gibi CSS değişkenleri olarak döndürür. */
export function cssVariables(): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(color)) vars[`--color-${kebab(k)}`] = v;
  for (const [k, v] of Object.entries(radius)) vars[`--radius-${kebab(k)}`] = `${v}px`;
  vars["--font-display"] = font.display;
  vars["--font-body"] = font.body;
  vars["--touch-target"] = `${touchTarget}px`;
  vars["--felt-background"] = feltBackground;
  return vars;
}

export function applyTokens(root: HTMLElement = document.documentElement): void {
  for (const [k, v] of Object.entries(cssVariables())) root.style.setProperty(k, v);
}
