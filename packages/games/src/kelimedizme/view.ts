/** Kelime Dizmece: tahta, harfler, puanlama, görüş ve hamleler (docs/kurallar/kelimedizme.md). */
import { isIndex, isRecord, type BaseView, type RuleField } from "../core.js";
import { LETTER_COUNT, isWord, wordOf } from "../words/dictionary.js";

export interface KelimeDizmeRules {
  /** Torba: `full` 100 harf, `half` 50 harf (kısa oyun). */
  readonly bag: "full" | "half";
}

export const KELIME_DIZME_FIELDS: readonly RuleField<KelimeDizmeRules>[] = [{ key: "bag", kind: "choice", options: ["full", "half"], fallback: "full" }];

export const DIZME_SIZE = 15;
export const DIZME_CELLS = DIZME_SIZE * DIZME_SIZE;
export const DIZME_CENTER = 112;
export const DIZME_RACK = 7;
/** Bütün harflerini tek hamlede koyanın ek puanı. */
export const DIZME_ALL_BONUS = 50;
/** Istakada joker. */
export const JOKER = LETTER_COUNT;

/** Harf sırasıyla [adet, puan]: a b c ç d e f g ğ h ı i j k l m n o ö p r s ş t u ü v y z. */
const LETTERS: readonly (readonly [number, number])[] = [
  [12, 1], [2, 3], [2, 4], [2, 4], [2, 3], [8, 1], [1, 7], [1, 5], [1, 8], [1, 5], [4, 2], [7, 1], [1, 10], [7, 1], [7, 1], [4, 2], [5, 1], [3, 2], [1, 7], [1, 5], [6, 1], [3, 2], [2, 4], [5, 1], [3, 2], [2, 3], [1, 7], [2, 3], [2, 4],
];
export const letterPoints = (letter: number): number => (letter >= LETTER_COUNT ? 0 : LETTERS[letter]![1]);
/** 98 harf ve 2 joker. */
export const DIZME_BAG: readonly number[] = [...LETTERS.flatMap(([n], letter) => Array.from({ length: n }, () => letter)), JOKER, JOKER];

/** Özel kareler: `k3` kelime ×3, `k2` kelime ×2, `h3` harf ×3, `h2` harf ×2. */
export type Premium = "k3" | "k2" | "h3" | "h2";
const PREMIUM_AT: Readonly<Record<Premium, readonly (readonly [number, number])[]>> = {
  k3: [[0, 4]],
  k2: [[2, 2], [3, 3], [1, 6], [7, 7]],
  h3: [[3, 5], [5, 5], [0, 0]],
  h2: [[0, 7], [1, 3], [4, 7], [6, 6], [4, 4], [2, 5]],
};
/** Çeyrekteki kareler sekiz yöne yansıtılır: tahta her yandan aynı. */
export const DIZME_PREMIUM: readonly (Premium | null)[] = (() => {
  const out: (Premium | null)[] = Array.from({ length: DIZME_CELLS }, () => null);
  for (const [kind, list] of Object.entries(PREMIUM_AT) as [Premium, readonly (readonly [number, number])[]][])
    for (const [a, b] of list)
      for (const [r, c] of [[a, b], [b, a]] as const) for (const row of [r, 14 - r]) for (const col of [c, 14 - c]) out[row * DIZME_SIZE + col] = kind;
  return out;
})();

/** Tahtadaki kare: 0 boş; harf + 1; joker ise + 32. */
export const cellLetter = (cell: number): number => (cell & 31) - 1;
export const cellIsJoker = (cell: number): boolean => cell >= 32;
export const cellPoints = (cell: number): number => (cell === 0 || cellIsJoker(cell) ? 0 : letterPoints(cellLetter(cell)));
export const toCell = (letter: number, joker: boolean): number => letter + 1 + (joker ? 32 : 0);

export interface DizmeTile {
  readonly at: number;
  /** Harfin sırası (jokerde seçilen harf). */
  readonly letter: number;
  readonly joker: boolean;
}

export type KelimeDizmeMove =
  | { readonly type: "place"; readonly tiles: readonly DizmeTile[] }
  /** Istakadaki harfler (joker 29) torbayla değişir; sıra geçer. */
  | { readonly type: "swap"; readonly letters: readonly number[] }
  | { readonly type: "pass" };

export interface DizmeWord {
  readonly word: string;
  readonly points: number;
  readonly cells: readonly number[];
}
export interface DizmeLast {
  readonly seat: number;
  readonly cells: readonly number[];
  readonly words: readonly DizmeWord[];
  readonly points: number;
}

export interface KelimeDizmeView extends BaseView<KelimeDizmeRules> {
  readonly board: readonly number[];
  readonly rack: readonly number[];
  readonly rackCounts: readonly number[];
  readonly bag: number;
  /** Son konan kelime. */
  readonly last: DizmeLast | null;
  /** Her oyuncunun en yüksek puanlı kelimesi. */
  readonly best: readonly ({ readonly word: string; readonly points: number } | null)[];
  /** Art arda puansız hamle: `stallLimit` olunca oyun biter. */
  readonly stall: number;
}

/** Bu kadar puansız hamle art arda gelince oyun biter (herkes ikişer kez). */
export const stallLimit = (players: number): number => players * 2;
/** Harf değiştirmek için torbada en az bu kadar harf olmalı. */
export const DIZME_SWAP_MIN = DIZME_RACK;

export type DizmeProblem = "empty" | "line" | "gap" | "center" | "touch" | "word" | "short";
export type DizmeCheck = { readonly ok: true; readonly points: number; readonly words: readonly DizmeWord[] } | { readonly ok: false; readonly problem: DizmeProblem; readonly words: readonly DizmeWord[]; readonly bad: readonly string[] };

/** Konan harfleri denetler ve puanlar. `known`: kelime sözlükte mi (testte değiştirilebilir). */
export function checkPlacement(board: readonly number[], tiles: readonly DizmeTile[], known: (word: string) => boolean = isWord): DizmeCheck {
  const no = (problem: DizmeProblem, words: readonly DizmeWord[] = [], bad: readonly string[] = []): DizmeCheck => ({ ok: false, problem, words, bad });
  if (tiles.length === 0) return no("empty");
  const placed = new Map(tiles.map((t) => [t.at, toCell(t.letter, t.joker)]));
  const at = (cell: number) => placed.get(cell) ?? board[cell]!;
  const first = tiles[0]!.at;
  const sameRow = tiles.every((t) => Math.floor(t.at / DIZME_SIZE) === Math.floor(first / DIZME_SIZE));
  const sameCol = tiles.every((t) => t.at % DIZME_SIZE === first % DIZME_SIZE);
  if (!sameRow && !sameCol) return no("line");

  /** `cell`den geçen kelimenin kareleri (yön: 1 yatay, 15 dikey). */
  const lineOf = (cell: number, step: number): number[] => {
    const edge = (c: number, dir: number) => (step === 1 ? (dir < 0 ? c % DIZME_SIZE === 0 : c % DIZME_SIZE === DIZME_SIZE - 1) : dir < 0 ? c < DIZME_SIZE : c >= DIZME_CELLS - DIZME_SIZE);
    let start = cell;
    while (!edge(start, -1) && at(start - step) !== 0) start -= step;
    const out = [start];
    for (let c = start; !edge(c, 1) && at(c + step) !== 0; ) out.push((c += step));
    return out;
  };
  // Tek harfte ana yön: yatayda kelime kuruyorsa yatay, yoksa dikey.
  const main = tiles.length === 1 ? (lineOf(first, 1).length > 1 ? 1 : DIZME_SIZE) : sameRow ? 1 : DIZME_SIZE;
  const across = lineOf(first, main);
  if (!tiles.every((t) => across.includes(t.at))) return no("gap");
  const blank = board.every((c) => c === 0);
  const lines = [across, ...tiles.map((t) => lineOf(t.at, main === 1 ? DIZME_SIZE : 1))].filter((l) => l.length > 1);
  if (blank && !placed.has(DIZME_CENTER)) return no("center");
  if (!blank && lines.every((l) => l.every((c) => placed.has(c)))) return no("touch");
  if (lines.length === 0) return no("short");

  const words = lines.map((cells): DizmeWord => {
    let sum = 0;
    let times = 1;
    for (const c of cells) {
      const own = placed.has(c) ? DIZME_PREMIUM[c]! : null;
      sum += cellPoints(at(c)) * (own === "h3" ? 3 : own === "h2" ? 2 : 1);
      times *= own === "k3" ? 3 : own === "k2" ? 2 : 1;
    }
    return { word: wordOf(cells.map((c) => cellLetter(at(c)))), points: sum * times, cells };
  });
  const bad = words.filter((w) => !known(w.word)).map((w) => w.word);
  if (bad.length > 0) return no("word", words, bad);
  return { ok: true, words, points: words.reduce((n, w) => n + w.points, 0) + (tiles.length === DIZME_RACK ? DIZME_ALL_BONUS : 0) };
}

/** Istakadan harfleri düşer; ıstakada yoksa null. */
export function takeLetters(rack: readonly number[], letters: readonly number[]): number[] | null {
  const left = [...rack];
  for (const l of letters) {
    const at = left.indexOf(l);
    if (at < 0) return null;
    left.splice(at, 1);
  }
  return left;
}
export const usedLetters = (tiles: readonly DizmeTile[]): number[] => tiles.map((t) => (t.joker ? JOKER : t.letter));

export function parseKelimeDizmeMove(raw: unknown): KelimeDizmeMove | null {
  if (!isRecord(raw)) return null;
  if (raw.type === "pass") return { type: "pass" };
  if (raw.type === "swap") {
    const letters = raw.letters;
    return Array.isArray(letters) && letters.length > 0 && letters.length <= DIZME_RACK && letters.every((l) => isIndex(l, JOKER + 1)) ? { type: "swap", letters: [...(letters as number[])] } : null;
  }
  if (raw.type !== "place" || !Array.isArray(raw.tiles) || raw.tiles.length === 0 || raw.tiles.length > DIZME_RACK) return null;
  const tiles: DizmeTile[] = [];
  for (const t of raw.tiles as unknown[]) {
    if (!isRecord(t) || !isIndex(t.at, DIZME_CELLS) || !isIndex(t.letter, LETTER_COUNT) || typeof t.joker !== "boolean") return null;
    tiles.push({ at: t.at, letter: t.letter, joker: t.joker });
  }
  return { type: "place", tiles };
}
