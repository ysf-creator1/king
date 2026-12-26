/** Kelime yarışları (Kelime Yarışı, Word Race): görüş, hamleler ve masa ayarları (docs/kurallar/kelimeyarisi.md). */
import { MULTI_ALL, isRecord, type BaseView, type RuleField } from "../core.js";

export interface KelimeYarisiRules {
  /** Kaç kelime sorulur. */
  readonly words: number;
  /** Bir kelimenin süresi, saniye; uzun kelimede `extraTime` eklenir. */
  readonly time: number;
  /** Seçilen kategoriler (`YARIS_CATEGORIES`); hepsi `MULTI_ALL`. */
  readonly categories: string;
  /** Seçilen seviyeler (`YARIS_LEVELS`); `MULTI_ALL` kolaydan zora karışık. */
  readonly level: string;
}

export const YARIS_CATEGORIES = ["cocuk", "nostalji", "mutfak", "hayvan", "doga", "ev", "insan", "meslek", "okul", "bilim", "yol", "spor", "sanat", "yer", "deyim", "diger"] as const;
export type YarisCategory = (typeof YARIS_CATEGORIES)[number];
export const YARIS_LEVELS = ["easy", "medium", "hard", "extreme"] as const;
/** İpucunda yazan: kategori; "Diğer" kelimelerde kelimenin türü. */
export type YarisLabel = Exclude<YarisCategory, "cocuk" | "diger"> | "eylem" | "sifat" | "isim";

export const KELIMEYARISI_FIELDS: readonly RuleField<KelimeYarisiRules>[] = [
  { key: "words", kind: "choice", options: [5, 10, 15, 20], fallback: 10, quick: true },
  { key: "categories", kind: "multi", options: YARIS_CATEGORIES, fallback: MULTI_ALL, quick: true },
  { key: "level", kind: "multi", options: YARIS_LEVELS, fallback: MULTI_ALL, quick: true },
  { key: "time", kind: "choice", options: [30, 45, 60, 90], fallback: 60 },
];

/** Çevrimiçi yarışta en çok kişi. */
export const YARIS_MAX_PLAYERS = 100;
/** Bundan kalabalık masada ekran herkesi tek tek değil sıralamayı gösterir. */
export const YARIS_CROWD = 4;

/** Bulma sırasına göre puan: ilk dördü, ardından 10. sıraya kadar 2, sonrası 1. */
export const YARIS_POINTS = [10, 7, 5, 3] as const;
export const pointsFor = (rank: number): number => YARIS_POINTS[rank] ?? (rank < 10 ? 2 : 1);
/** İlk bulandan sonra öbürlerine kalan süre (kelimenin kendi süresini aşmaz; uzun kelimede `extraTime` eklenir), ms. */
export const YARIS_AFTER_FIRST = 30_000;
/** Cevap ekranı bu kadar durur (herkes "Sıradaki" derse daha kısa), ms. */
export const YARIS_REVEAL = 7_000;
/** Bu kadar sürede bir, bir harf daha açılır (biri kelimeyi bulsa da), ms. */
export const YARIS_HINT_EVERY = 10_000;
/** Uzun kelime: bu uzunluktan sonraki her harf süreyi `YARIS_LETTER_TIME` uzatır. */
const YARIS_LONG = 6;
const YARIS_LETTER_TIME = 5_000;
/** Uzun kelimenin ek süresi (kelimenin süresine de ilk bulandan sonra kalana da eklenir), ms. */
export const extraTime = (length: number): number => Math.max(0, length - YARIS_LONG) * YARIS_LETTER_TIME;
/** `ms` geçince açık olması gereken harf sayısı: 8-9 harfte ilk ipucu, 10 harften sonra ilk iki ipucu ikişer harf açar. */
export function lettersOpen(length: number, ms: number): number {
  const steps = Math.floor(ms / YARIS_HINT_EVERY);
  return steps + Math.min(steps, length >= 10 ? 2 : length >= 8 ? 1 : 0);
}
/** İpucu en az bu kadar harfi kapalı bırakır. */
export const YARIS_KEEP_CLOSED = 2;
/** Kelimenin kategorisi bu kadar sonra görünür, ms. */
export const YARIS_CATEGORY_AT = 10_000;

/** Bir soru. */
export interface Puzzle {
  /** İlki sorulan kelime; ikili kelime boşluksuz yazılır. */
  readonly answers: readonly string[];
  /** İkili kelimede ilk kelimenin harf sayısı; tek kelimede 0. */
  readonly gap: number;
  /** Yarışın seviye listesindeki sırası. */
  readonly level: number;
  readonly categories: readonly string[];
  /** İpucunda yazan. */
  readonly label: string;
  /** Yabancı dildeki kelimenin Türkçesi. */
  readonly meaning?: string;
}

export type KelimeYarisiMove = { readonly type: "guess"; readonly word: string } | { readonly type: "giveUp" } | { readonly type: "ready" };

export interface KelimeYarisiView extends BaseView<KelimeYarisiRules> {
  readonly stage: "solve" | "reveal";
  /** Kaçıncı kelime (0'dan). */
  readonly question: number;
  /** Karışık harfler. */
  readonly letters: string;
  /** İkili kelimede ilk kelimenin harf sayısı; tek kelimede 0. */
  readonly gap: number;
  /** Kelimenin kategorisi; henüz açılmadıysa null. */
  readonly category: string | null;
  /** Bu aşamada geçen süre ve aşamanın sonu, ms. */
  readonly clock: number;
  readonly limit: number;
  /** Açılan harfler (yerlerinde); açılmayan null. */
  readonly hint: readonly (string | null)[];
  /** Kim kaç ms'de buldu; bulamayan (ya da henüz bulmayan) null. */
  readonly found: readonly (number | null)[];
  /** Benim bulduğum kelime. */
  readonly word: string | null;
  /** Pas diyen koltuklar. */
  readonly passed: readonly number[];
  /** Benim son yanlış denemem ve kaçıncı olduğu. */
  readonly wrong: { readonly word: string; readonly n: number } | null;
  /** Kelime açıklanınca: sorulan kelime, boşluksuz (sonra aynı harflerden öbürleri) ve bu kelimede alınan puanlar. */
  readonly answers: readonly string[] | null;
  readonly gained: readonly number[] | null;
  /** Yabancı kelimenin Türkçesi: kelimeyi bulana hemen, öbürlerine kelime açılınca. Türkçe yarışta hep null. */
  readonly meaning: string | null;
  /** Oyuncuların bütün kelimelerdeki toplam süresi (bulamadığı kelime tam süre sayılır), ms. */
  readonly times: readonly number[];
}

/** Sıralı harfler: aynı harflerden kurulan kelimelerin ortak anahtarı. */
export const lettersKey = (letters: string): string => [...letters].sort().join("");
export const sameLetters = (a: string, b: string): boolean => lettersKey(a) === lettersKey(b);

/** Genel sıra (0'dan): çok puan önde, eşitse toplam süresi kısa olan. Tam eşitler aynı sırada. */
export const standing = (view: Pick<KelimeYarisiView, "scores" | "times">, seat: number): number =>
  view.scores.filter((s, i) => s > view.scores[seat]! || (s === view.scores[seat]! && view.times[i]! < view.times[seat]!)).length;

export function parseRaceMove(raw: unknown, alphabet: string): KelimeYarisiMove | null {
  if (!isRecord(raw)) return null;
  if (raw.type === "giveUp" || raw.type === "ready") return { type: raw.type };
  if (raw.type !== "guess" || typeof raw.word !== "string" || raw.word.length < 2 || raw.word.length > 12) return null;
  return [...raw.word].every((ch) => alphabet.includes(ch)) ? { type: "guess", word: raw.word } : null;
}
