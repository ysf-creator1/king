/** Kelime Yarışı: görüş, hamleler ve masa ayarları (docs/kurallar/kelimeyarisi.md). */
import { isRecord, type BaseView, type RuleField } from "../core.js";
import { ALPHABET } from "../words/dictionary.js";

export interface KelimeYarisiRules {
  /** Kaç kelime sorulur. */
  readonly words: number;
  /** Bir kelimenin süresi, saniye. */
  readonly time: number;
  /** Kelimeler: `short` 4–5 harf, `mixed` giderek uzar, `long` 7–9 harf. */
  readonly length: "short" | "mixed" | "long";
}

export const KELIMEYARISI_FIELDS: readonly RuleField<KelimeYarisiRules>[] = [
  { key: "words", kind: "choice", options: [5, 8, 10, 15], fallback: 8 },
  { key: "time", kind: "choice", options: [30, 45, 60, 90], fallback: 60 },
  { key: "length", kind: "choice", options: ["short", "mixed", "long"], fallback: "mixed" },
];

/** Bulma sırasına göre puan. */
export const YARIS_POINTS = [10, 7, 5, 3] as const;
/** İlk bulandan sonra öbürlerine kalan süre (kelimenin kendi süresini aşmaz), ms. */
export const YARIS_AFTER_FIRST = 20_000;
/** Cevap ekranı bu kadar durur (herkes "Sıradaki" derse daha kısa), ms. */
export const YARIS_REVEAL = 7_000;
/** Sürenin bu kadarı geçince ilk, sonra son harf görünür. */
export const YARIS_HINTS = [0.5, 0.75] as const;

export type KelimeYarisiMove = { readonly type: "guess"; readonly word: string } | { readonly type: "giveUp" } | { readonly type: "ready" };

export interface YarisFound {
  /** Kelimeyi bulana kadar geçen süre, ms. */
  readonly ms: number;
  /** Bulduğu kelime; kelime açıklanana kadar başkalarında null. */
  readonly word: string | null;
}

export interface KelimeYarisiView extends BaseView<KelimeYarisiRules> {
  readonly stage: "solve" | "reveal";
  /** Kaçıncı kelime (0'dan). */
  readonly question: number;
  /** Karışık harfler. */
  readonly letters: string;
  /** Bu aşamada geçen süre ve aşamanın sonu, ms. */
  readonly clock: number;
  readonly limit: number;
  /** Açılan harfler (yerlerinde); açılmayan null. */
  readonly hint: readonly (string | null)[];
  readonly found: readonly (YarisFound | null)[];
  readonly gaveUp: readonly boolean[];
  /** Benim son yanlış denemem ve kaçıncı olduğu. */
  readonly wrong: { readonly word: string; readonly n: number } | null;
  /** Kelime açıklanınca: sorulan kelime (sonra aynı harflerden öbürleri) ve bu kelimede alınan puanlar. */
  readonly answers: readonly string[] | null;
  readonly gained: readonly number[] | null;
  readonly ready: readonly boolean[];
  /** Oyuncuların bütün kelimelerdeki toplam süresi (bulamadığı kelime tam süre sayılır), ms. */
  readonly times: readonly number[];
}

export const sameLetters = (a: string, b: string): boolean => a.length === b.length && [...a].sort().join("") === [...b].sort().join("");

export function parseKelimeYarisiMove(raw: unknown): KelimeYarisiMove | null {
  if (!isRecord(raw)) return null;
  if (raw.type === "giveUp" || raw.type === "ready") return { type: raw.type };
  if (raw.type !== "guess" || typeof raw.word !== "string" || raw.word.length < 2 || raw.word.length > 12) return null;
  return [...raw.word].every((ch) => ALPHABET.includes(ch)) ? { type: "guess", word: raw.word } : null;
}
