/** Kelime Yarışı soruları: kelime, aynı harflerden kurulan öbür doğru cevaplar, kategorileri ve seviyesi. */
import { PUZZLE_DATA } from "./puzzles.js";
import { lettersKey, type YarisCategory, type YarisLabel } from "./view.js";

export interface Puzzle {
  /** İlki sorulan kelime; ikili kelime boşluksuz yazılır. */
  readonly answers: readonly string[];
  /** İkili kelimede ilk kelimenin harf sayısı; tek kelimede 0. */
  readonly gap: number;
  /** `YARIS_LEVELS` sırası. */
  readonly level: number;
  readonly categories: readonly YarisCategory[];
  /** İpucunda yazan. */
  readonly label: YarisLabel;
}

/** puzzles.ts'teki harf → kategori (scripts/yaris.mjs ile aynı). */
const CODES: Readonly<Record<string, YarisLabel | "cocuk">> = {
  c: "cocuk", o: "nostalji", m: "mutfak", h: "hayvan", d: "doga", e: "ev", i: "insan", p: "meslek", k: "okul", b: "bilim", y: "yol", t: "spor", z: "sanat", l: "yer", x: "deyim", v: "eylem", s: "sifat", n: "isim",
};
const isKind = (label: string): boolean => label === "eylem" || label === "sifat" || label === "isim";

export const PUZZLES: readonly Puzzle[] = PUZZLE_DATA.split(";").flatMap((group) => {
  const [head, list] = group.split(":") as [string, string];
  const labels = [...head.slice(1)].map((c) => CODES[c]!);
  const categories = [...new Set(labels.map((l) => (isKind(l) ? "diger" : l) as YarisCategory))];
  const label = labels.find((l): l is YarisLabel => l !== "cocuk") ?? "isim";
  return list.split(" ").map((entry): Puzzle => {
    const [first, ...others] = entry.split("/") as [string, ...string[]];
    return { answers: [first.replace("_", ""), ...others], gap: Math.max(0, first.indexOf("_")), level: Number(head[0]), categories, label };
  });
});

let byKey: Map<string, readonly string[]> | null = null;

/** Bu harflerden kurulan kelimeler; yoksa boş. */
export function answersFor(letters: string): readonly string[] {
  byKey ??= new Map(PUZZLES.map((p) => [lettersKey(p.answers[0]!), p.answers]));
  return byKey.get(lettersKey(letters)) ?? [];
}
