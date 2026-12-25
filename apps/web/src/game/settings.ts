/** Küçük ayarlar localStorage'da (SPEC §2, §7). Ayarlar ekranı: screens/settings/Settings.tsx. */
import type { Suit } from "@king/engine";
import { DECK_IDS, type DeckId } from "../theme/decks";
import { paceOf } from "./motion";

export type GameSpeed = "normal" | "fast" | "instant";
/** Yazı boyutu: Normal, Büyük (%115), Çok büyük (%130); bkz. global.css `data-text`. */
export type TextSize = "normal" | "large" | "xlarge";
/** Kart ve taş boyu: Büyük'te eldeki ve masadaki kartlar ×1,2, dikey ekranda ıstaka bir sıra fazla (taşlar büyür). */
export type CardSize = "normal" | "large";
/** Kart nasıl oynanır: dokun-seç (dokun, sonra tekrar dokun ya da sürükle), tek dokunuş, yalnız sürükle. */
export type PlayStyle = "tap" | "oneTap" | "drag";
/** El sıralaması: renk sırası. Siyah–kırmızı sırayla iki seçenek. */
export type SuitOrder = "SHCD" | "HSDC";
export type RankOrder = "desc" | "asc";
/** Tavla tahtasının görünüşü: Sedefli ceviz, İznik çinisi, Bordo kadife, Klasik. */
export type TavlaSkin = "walnut" | "tile" | "velvet" | "classic";
/** Zar atma: parmakla savur, fincanla salla, hızlı. */
export type TavlaDice = "throw" | "cup" | "quick";
/** Pul: havadan (dokun-seç), kayarak (dokun-seç), tek dokunuş (büyük zar hemen oynanır). Sürüklemek hepsinde olur. */
export type TavlaMoves = "air" | "slide" | "oneTap";
/** Gidilecek yer: hayalet pul, ışıklı dilim, ikisi. */
export type TavlaTargets = "ghost" | "glow" | "both";

/** Ayarlar'da seçilenler: hareketli (hız 1–10 ile) ya da anında. "fast" eski kayıtlarda kalır, okunurken hız 7 olur. */
export const GAME_SPEEDS: readonly GameSpeed[] = ["normal", "instant"];
/** Animasyon hızı 1 (en yavaş) – 10 (en hızlı). 18.12'deki "Normal" ≈ 5,5; kullanıcı biraz daha yavaş istedi. */
export const ANIM_SPEEDS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"] as const;
export const DEFAULT_ANIM_SPEED = 4;
export const TEXT_SIZES: readonly TextSize[] = ["normal", "large", "xlarge"];
export const CARD_SIZES: readonly CardSize[] = ["normal", "large"];
/** Kart boyu katı (CSS'te `--card-b`, theme/global.css `data-cards`). */
export const CARD_BOOST: Readonly<Record<CardSize, number>> = { normal: 1, large: 1.2 };
export const PLAY_STYLES: readonly PlayStyle[] = ["tap", "oneTap", "drag"];
export const SUIT_ORDERS: readonly SuitOrder[] = ["SHCD", "HSDC"];
export const RANK_ORDERS: readonly RankOrder[] = ["desc", "asc"];
export const TAVLA_SKINS: readonly TavlaSkin[] = ["walnut", "tile", "velvet", "classic"];
export const TAVLA_DICE: readonly TavlaDice[] = ["throw", "cup", "quick"];
export const TAVLA_MOVES: readonly TavlaMoves[] = ["air", "slide", "oneTap"];
export const TAVLA_TARGETS: readonly TavlaTargets[] = ["ghost", "glow", "both"];

export interface Settings {
  readonly speed: GameSpeed;
  readonly textSize: TextSize;
  readonly cardSize: CardSize;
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
  /** Tavla tahtası (kullanıcının seçtiği varsayılanlar, 26.12.2026). */
  readonly tavlaSkin: TavlaSkin;
  readonly tavlaDice: TavlaDice;
  readonly tavlaMoves: TavlaMoves;
  readonly tavlaTargets: TavlaTargets;
  /** Atılan zarın kahvehane adı ("Şeş beş") tahtada belirir. */
  readonly tavlaNames: boolean;
  /** Animasyon ve bekleme hızı: 1 en yavaş, 10 en hızlı. */
  readonly animSpeed: number;
  /** Masada açıklama yazıları (durum satırı, ipuçları). Kapalıyken yalnız kritik bilgi ve uyarılar çıkar. */
  readonly infoTexts: boolean;
  /** 101'de yere işlenebilecek taşı atarken uyar. */
  readonly yuzBirWarn: boolean;
  /** "Dayı'ya söyle" kafası ana ekran dışında da kenarda dursun (çarpısına basınca kapanır). */
  readonly dayi: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  speed: "normal",
  textSize: "normal",
  cardSize: "normal",
  playStyle: "oneTap",
  deck: "classic",
  bigIndices: false,
  suitOrder: "SHCD",
  rankOrder: "desc",
  sound: true,
  vibration: true,
  reduceMotion: false,
  showOnline: true,
  tileShapes: true,
  tavlaConfirm: false,
  tavlaSkin: "walnut",
  tavlaDice: "throw",
  tavlaMoves: "oneTap",
  tavlaTargets: "both",
  tavlaNames: true,
  animSpeed: DEFAULT_ANIM_SPEED,
  infoTexts: false,
  yuzBirWarn: true,
  dayi: true,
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
/** Kayıtta bu işaret varsa taş şekli ayarı yeni varsayılandan (açık) sonra kaydedilmiştir. */
const SHAPES_MARK = "shapesDefaultOn";

export function normalizeSettings(raw: unknown): Settings {
  const p = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  const beforeRound4 = !("tileShapes" in p);
  const storedStyle = PLAY_STYLES.includes(p.playStyle as PlayStyle) && !(beforeRound4 && p.playStyle === "tap") ? (p.playStyle as PlayStyle) : undefined;
  return {
    speed: p.speed === "instant" ? "instant" : "normal",
    textSize: pick(TEXT_SIZES, p.textSize, d.textSize),
    cardSize: pick(CARD_SIZES, p.cardSize, d.cardSize),
    playStyle: storedStyle ?? (p.oneTapPlay === true ? "oneTap" : d.playStyle),
    deck: pick(DECK_IDS, p.deck, d.deck),
    bigIndices: bool(p.bigIndices, d.bigIndices),
    suitOrder: pick(SUIT_ORDERS, p.suitOrder, d.suitOrder),
    rankOrder: pick(RANK_ORDERS, p.rankOrder, d.rankOrder),
    sound: bool(p.sound, d.sound),
    vibration: bool(p.vibration, d.vibration),
    reduceMotion: bool(p.reduceMotion, d.reduceMotion),
    showOnline: bool(p.showOnline, d.showOnline),
    // 22.12.2026'dan beri şekiller varsayılan açık (kullanıcı kararı): o günden önce kaydedilen "kapalı" bir kez açılır.
    tileShapes: p[SHAPES_MARK] === true ? bool(p.tileShapes, d.tileShapes) : true,
    tavlaConfirm: bool(p.tavlaConfirm, d.tavlaConfirm),
    tavlaSkin: pick(TAVLA_SKINS, p.tavlaSkin, d.tavlaSkin),
    tavlaDice: pick(TAVLA_DICE, p.tavlaDice, d.tavlaDice),
    tavlaMoves: pick(TAVLA_MOVES, p.tavlaMoves, d.tavlaMoves),
    tavlaTargets: pick(TAVLA_TARGETS, p.tavlaTargets, d.tavlaTargets),
    tavlaNames: bool(p.tavlaNames, d.tavlaNames),
    // Eski "Hızlı" seçimi hız 7 olur.
    animSpeed: typeof p.animSpeed === "number" && Number.isInteger(p.animSpeed) && p.animSpeed >= 1 && p.animSpeed <= 10 ? p.animSpeed : p.speed === "fast" ? 7 : d.animSpeed,
    infoTexts: bool(p.infoTexts, d.infoTexts),
    yuzBirWarn: bool(p.yuzBirWarn, d.yuzBirWarn),
    dayi: bool(p.dayi, d.dayi),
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
    storage?.setItem(KEY, JSON.stringify({ ...settings, [SHAPES_MARK]: true }));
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

/**
 * King: kontrat seçilince ortada duyurunun görünme süresi (ms). Rakipler bu süre bitmeden ilk kartı atmaz.
 * Kendi seçtiğin kontrat daha kısa görünür. Hız 5,5'te 1,6 sn / 1 sn; "anında" hızda duyuru yok.
 */
export function announceFor(settings: Pick<Settings, "speed" | "animSpeed">, own: boolean): number {
  return Math.round((own ? 500 : 800) * paceOf(settings));
}

/**
 * Rakip bekleme ve el toplama süreleri hareket hızıyla aynı katla değişir (game/motion.ts `paceOf`):
 * böylece hareketler ve beklemeler birbirine göre hep aynı oranda kalır.
 * Hız 5,5'te (kat 2): rakip 0,85–1,15 sn, tamamlanan el 1,3 sn yerde (toplanma dahil).
 */
export function timingFor(settings: Pick<Settings, "speed" | "animSpeed">): Timing {
  const pace = paceOf(settings);
  if (pace === 0) return { botMin: 0, botMax: 0, trickHold: 0 };
  return { botMin: Math.round(425 * pace), botMax: Math.round(575 * pace), trickHold: Math.round(650 * pace) };
}
