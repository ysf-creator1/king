/**
 * Kart desenleri (docs/TASARIM.md §4, design/source/KartDesenleri.dc.html). Değerler tek kaynak burada;
 * seçili deste `applyDeck()` ile `--deck-*` CSS değişkenlerine yazılır, kart bileşenleri bunları kullanır.
 * Desenler CSS ile çizilir: görsel dosyası yok, çevrimdışı çalışır.
 */
import { color } from "./tokens";

export type DeckId = "plain" | "classic" | "geometric" | "cini" | "tezhip";

export const DECK_IDS: readonly DeckId[] = ["plain", "classic", "geometric", "cini", "tezhip"];

export interface DeckStyle {
  /** Desen yoğunluğu 1–5 (seçim listesindeki noktalar). */
  readonly level: number;
  /** Ön yüz zemini (CSS background). */
  readonly face: string;
  /** Ön yüz zeminin metin kontrastı için düz rengi (şeritli zeminde ağırlıklı renk). */
  readonly faceSolid: string;
  /** Ön yüz iç bordürü (box-shadow; boş olabilir). */
  readonly faceInset: string;
  readonly red: string;
  readonly black: string;
  readonly rankFamily: "display" | "body";
  readonly rankWeight: number;
  readonly rankItalic: boolean;
  /** Ön yüzde soldan şerit varsa içerik bu kadar sağa kayar (px). */
  readonly faceInsetLeft: number;
  /** Arka yüz (CSS background) ve bordürü (box-shadow). */
  readonly back: string;
  readonly backInset: string;
}

export const DECKS: Readonly<Record<DeckId, DeckStyle>> = {
  plain: {
    level: 1,
    face: "#FFFFFF",
    faceSolid: "#FFFFFF",
    faceInset: "",
    red: color.suitRed,
    black: color.suitBlack,
    rankFamily: "body",
    rankWeight: 700,
    rankItalic: false,
    faceInsetLeft: 0,
    back: "#1F5A45",
    backInset: "inset 0 0 0 4px #F6F1E4",
  },
  classic: {
    level: 2,
    // Tasarım 08'de #F6F1E4; masa tasarımlarındaki (03–06) kart yüzüyle aynı kalsın diye cardFace.
    face: color.cardFace,
    faceSolid: color.cardFace,
    faceInset: "",
    red: color.suitRed,
    black: color.suitBlack,
    rankFamily: "display",
    rankWeight: 700,
    rankItalic: false,
    faceInsetLeft: 0,
    back: "repeating-linear-gradient(45deg, #9E2B33 0 3px, #B8424A 3px 6px)",
    backInset: "inset 0 0 0 4px #F6F1E4",
  },
  geometric: {
    level: 3,
    face: "linear-gradient(90deg, #E8B43C 0 6px, #F4F4F0 6px)",
    faceSolid: "#F4F4F0",
    faceInset: "",
    red: color.suitRed,
    black: "#1D3557",
    rankFamily: "body",
    rankWeight: 800,
    rankItalic: false,
    faceInsetLeft: 5,
    back:
      "linear-gradient(45deg, #1D3557 25%, transparent 25%, transparent 75%, #1D3557 75%) 0 0/12px 12px, " +
      "linear-gradient(45deg, #1D3557 25%, #E8B43C 25%, #E8B43C 75%, #1D3557 75%) 6px 6px/12px 12px",
    backInset: "inset 0 0 0 4px #1D3557",
  },
  cini: {
    level: 4,
    face: "#F7F3EA",
    faceSolid: "#F7F3EA",
    faceInset: "inset 0 0 0 4px #F7F3EA, inset 0 0 0 5px #2BA3A8",
    red: "#B2352E",
    black: "#1B3A6B",
    rankFamily: "display",
    rankWeight: 700,
    rankItalic: false,
    faceInsetLeft: 0,
    back:
      "radial-gradient(circle, #F6F1E4 0 2px, transparent 3px) 0 0/12px 12px, " +
      "radial-gradient(circle, #2BA3A8 0 4px, transparent 5px) 6px 6px/12px 12px, #1B3A6B",
    backInset: "inset 0 0 0 4px #1B3A6B, inset 0 0 0 6px #2BA3A8",
  },
  tezhip: {
    level: 5,
    face: "#FBF4E2",
    faceSolid: "#FBF4E2",
    faceInset: "inset 0 0 0 4px #FBF4E2, inset 0 0 0 5px #C9962A",
    red: "#A3262F",
    black: "#2A1A12",
    rankFamily: "display",
    rankWeight: 700,
    rankItalic: true,
    faceInsetLeft: 0,
    back:
      "radial-gradient(circle, #E8B43C 0 12%, #6B1E2A 13% 20%, #E8B43C 21% 23%, transparent 24%), " +
      "repeating-radial-gradient(circle, #6B1E2A 0 4px, #7A2634 4px 8px)",
    backInset: "inset 0 0 0 3px #6B1E2A, inset 0 0 0 5px #E8B43C, inset 0 0 0 8px #6B1E2A, inset 0 0 0 9px #E8B43C",
  },
};

/** Büyük köşe rakamlarında köşe rakamı bu oranda büyür (TASARIM §4: ≈%30). */
export const BIG_INDEX_SCALE = 1.3;

/** Seçili destenin CSS değişkenleri. */
export function deckVariables(id: DeckId, bigIndices: boolean): Record<string, string> {
  const d = DECKS[id];
  return {
    "--deck-face": d.face,
    "--deck-face-solid": d.faceSolid,
    "--deck-face-inset": d.faceInset === "" ? "0 0 0 0 transparent" : d.faceInset,
    "--deck-red": d.red,
    "--deck-black": d.black,
    "--deck-rank-family": d.rankFamily === "display" ? "var(--font-display)" : "var(--font-body)",
    "--deck-rank-weight": String(d.rankWeight),
    "--deck-rank-style": d.rankItalic ? "italic" : "normal",
    "--deck-rank-scale": bigIndices ? String(BIG_INDEX_SCALE) : "1",
    "--deck-inset-left": `${d.faceInsetLeft}px`,
    "--deck-back": d.back,
    "--deck-back-inset": d.backInset,
  };
}

export function applyDeck(id: DeckId, bigIndices: boolean, root: HTMLElement = document.documentElement): void {
  for (const [k, v] of Object.entries(deckVariables(id, bigIndices))) root.style.setProperty(k, v);
}
