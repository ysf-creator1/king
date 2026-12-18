/** Küçük ayarlar localStorage'da (SPEC §2, §7). Ayarlar ekranı: screens/settings/Settings.tsx. */
import type { Suit } from "@king/engine";
import { DECK_IDS, type DeckId } from "../theme/decks";

export type GameSpeed = "normal" | "fast" | "instant";
/** Yazı boyutu: Normal, Büyük (%115), Çok büyük (%130); bkz. global.css `data-text`. */
export type TextSize = "normal" | "large" | "xlarge";
/** Kart nasıl oynanır: dokun-seç (dokun, sonra tekrar dokun ya da sürükle), tek dokunuş, yalnız sürükle. */
export type PlayStyle = "tap" | "oneTap" | "drag";
/** El sıralaması: renk sırası. Siyah–kırmızı sırayla iki seçenek. */
export type SuitOrder = "SHCD" | "HSDC";
export type RankOrder = "desc" | "asc";

export const GAME_SPEEDS: readonly GameSpeed[] = ["normal", "fast", "instant"];
export const TEXT_SIZES: readonly TextSize[] = ["normal", "large", "xlarge"];
export const PLAY_STYLES: readonly PlayStyle[] = ["tap", "oneTap", "drag"];
export const SUIT_ORDERS: readonly SuitOrder[] = ["SHCD", "HSDC"];
export const RANK_ORDERS: readonly RankOrder[] = ["desc", "asc"];

export interface Settings {
  readonly speed: GameSpeed;
  readonly textSize: TextSize;
  readonly playStyle: PlayStyle;
  readonly deck: DeckId;
  /** Büyük köşe rakamları (TASARIM §4): bütün destelerde köşe rakamı ≈%30 büyür. */
  readonly bigIndices: boolean;
  readonly suitOrder: SuitOrder;
  readonly rankOrder: RankOrder;
  readonly sound: boolean;
  readonly vibration: boolean;
  /** Hareketi azalt: animasyonlar kısalır (işletim sisteminin ayarı da ayrıca dikkate alınır). */
  readonly reduceMotion: boolean;
  /** Çevrimiçi görün: uygulama açıkken lobiye bağlanır, çevrimiçi listede görünür ve teklif alır. */
  readonly showOnline: boolean;
  /** Okey taşlarında renge göre şekil (renkleri ayırt etmekte zorlananlar için); kapalıyken gerçek taş gibi nokta. */
  readonly tileShapes: boolean;
  /** Tavlada son zardan sonra sıra "Tamam" ile mi geçsin (kapalıyken kendiliğinden geçer, kısa süre "Geri al" kalır). */
  readonly tavlaConfirm: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  speed: "normal",
  textSize: "normal",
  playStyle: "oneTap",
  deck: "classic",
  bigIndices: false,
  suitOrder: "SHCD",
  rankOrder: "desc",
  sound: true,
  vibration: true,
  reduceMotion: false,
  showOnline: true,
  tileShapes: false,
  tavlaConfirm: false,
};

const KEY = "king.settings";

function pick<T>(options: readonly T[], value: unknown, fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

/**
 * Bilinmeyen ya da bozuk alanlar varsayılana döner. M2–M5'teki `oneTapPlay` alanı `playStyle`'a çevrilir.
 * Tasarım turu 4'ten (18.12.2026) önce kaydedilmiş ayarlarda eski varsayılan "Dokun-seç" yeni varsayılana
 * ("Tek dokunuş") geçer; o turla gelen `tileShapes` alanı yoksa ayar o turdan öncedir.
 */
export function normalizeSettings(raw: unknown): Settings {
  const p = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  const beforeRound4 = !("tileShapes" in p);
  const storedStyle = PLAY_STYLES.includes(p.playStyle as PlayStyle) && !(beforeRound4 && p.playStyle === "tap") ? (p.playStyle as PlayStyle) : undefined;
  return {
    speed: pick(GAME_SPEEDS, p.speed, d.speed),
    textSize: pick(TEXT_SIZES, p.textSize, d.textSize),
    playStyle: storedStyle ?? (p.oneTapPlay === true ? "oneTap" : d.playStyle),
    deck: pick(DECK_IDS, p.deck, d.deck),
    bigIndices: bool(p.bigIndices, d.bigIndices),
    suitOrder: pick(SUIT_ORDERS, p.suitOrder, d.suitOrder),
    rankOrder: pick(RANK_ORDERS, p.rankOrder, d.rankOrder),
    sound: bool(p.sound, d.sound),
    vibration: bool(p.vibration, d.vibration),
    reduceMotion: bool(p.reduceMotion, d.reduceMotion),
    showOnline: bool(p.showOnline, d.showOnline),
    tileShapes: bool(p.tileShapes, d.tileShapes),
    tavlaConfirm: bool(p.tavlaConfirm, d.tavlaConfirm),
  };
}

export function loadSettings(storage: Storage | undefined = globalThis.localStorage): Settings {
  try {
    const raw = storage?.getItem(KEY);
    return raw ? normalizeSettings(JSON.parse(raw)) : DEFAULT_SETTINGS;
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

/** Elde renklerin gösterim sırası. */
export function suitOrderOf(order: SuitOrder): readonly Suit[] {
  return order === "HSDC" ? ["H", "S", "D", "C"] : ["S", "H", "C", "D"];
}

/** Zamanlamalar (ms). Rakip hamlesi 400–900 ms gecikmeyle gelir (docs/AI.md §2). */
export interface Timing {
  readonly botMin: number;
  readonly botMax: number;
  /** Tamamlanan elin yerde kalma süresi (toplanıp kazanana kayması dahil). */
  readonly trickHold: number;
}

export function timingFor(speed: GameSpeed): Timing {
  switch (speed) {
    case "instant":
      return { botMin: 0, botMax: 0, trickHold: 0 };
    case "fast":
      return { botMin: 350, botMax: 550, trickHold: 600 };
    default:
      // Kullanıcı geri bildirimi (15.12): kartlar arası ≈ 1 sn, atılan kart gözle izlenebilsin.
      // Tur 4 (18.12): el toplanması da görünsün: 1,1 sn bekler, 0,6 sn'de kazanana kayar.
      return { botMin: 850, botMax: 1150, trickHold: 1700 };
  }
}
