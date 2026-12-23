/**
 * Kelime Dizmece yapay zekâsı: yalnız görüşe bakar. Sözlük ağacında gezerek konabilecek bütün kelimeleri bulur.
 * - Kolay: kısa, yaygın kelimeler; puanı düşük olanlardan seçer.
 * - Orta: yaygın kelimeler; ortanın üstünde puanlılardan seçer.
 * - Zor: bütün sözlük; puanı ve elinde kalan harflerin işe yararlığını birlikte tartar.
 */
import { pickRandom, type Level } from "../core.js";
import { LETTER_COUNT, childOf, wordTrie, type Trie } from "../words/dictionary.js";
import {
  DIZME_ALL_BONUS,
  DIZME_CELLS,
  DIZME_CENTER,
  DIZME_PREMIUM,
  DIZME_RACK,
  DIZME_SIZE,
  DIZME_SWAP_MIN,
  JOKER,
  cellLetter,
  cellPoints,
  letterPoints,
  type DizmeTile,
  type KelimeDizmeMove,
  type KelimeDizmeView,
} from "./view.js";

export interface Placement {
  readonly tiles: readonly DizmeTile[];
  readonly points: number;
  /** Ana kelimenin uzunluğu. */
  readonly length: number;
  readonly rare: boolean;
}

/** Çapraz kelime: boş kareye hangi harfler konabilir (bit) ve komşu harflerin puanı; komşu yoksa −1. */
function crossChecks(t: Trie, board: readonly number[], step: number): { mask: Int32Array; sum: Int32Array } {
  const mask = new Int32Array(DIZME_CELLS).fill(-1);
  const sum = new Int32Array(DIZME_CELLS).fill(-1);
  const line = (c: number) => (step === 1 ? c % DIZME_SIZE : Math.floor(c / DIZME_SIZE));
  for (let cell = 0; cell < DIZME_CELLS; cell++) {
    if (board[cell] !== 0) continue;
    const before: number[] = [];
    for (let c = cell; line(c) > 0 && board[c - step] !== 0; ) before.unshift(board[(c -= step)]!);
    const after: number[] = [];
    for (let c = cell; line(c) < DIZME_SIZE - 1 && board[c + step] !== 0; ) after.push(board[(c += step)]!);
    if (before.length + after.length === 0) continue;
    sum[cell] = [...before, ...after].reduce((n, x) => n + cellPoints(x), 0);
    let bits = 0;
    let node = 0;
    for (const x of before) if ((node = childOf(t, node, cellLetter(x))) === 0) break;
    if (node !== 0 || before.length === 0)
      for (let l = 0; l < LETTER_COUNT; l++) {
        let n = childOf(t, node, l);
        for (const x of after) {
          if (n === 0) break;
          n = childOf(t, n, cellLetter(x));
        }
        if (n !== 0 && t.end[n] !== 0) bits |= 1 << l;
      }
    mask[cell] = bits;
  }
  return { mask, sum };
}

/** Konabilecek bütün kelimeler. */
export function findPlacements(board: readonly number[], rack: readonly number[]): Placement[] {
  const t = wordTrie();
  const out: Placement[] = [];
  const have = new Int8Array(LETTER_COUNT + 1);
  for (const l of rack) have[l]!++;
  const blank = board.every((c) => c === 0);
  for (const step of blank ? [1] : [1, DIZME_SIZE]) {
    const { mask, sum } = crossChecks(t, board, step === 1 ? DIZME_SIZE : 1);
    const cellOf = (row: number, i: number) => (step === 1 ? row * DIZME_SIZE + i : i * DIZME_SIZE + row);
    for (let row = 0; row < DIZME_SIZE; row++) {
      // Kelimenin değmesi gereken kareler: dolu kare, çapraz komşusu olan boş kare ya da ilk hamlede orta.
      const hook = Array.from({ length: DIZME_SIZE }, (_, i) => {
        const c = cellOf(row, i);
        return board[c] !== 0 || sum[c]! >= 0 || (blank && c === DIZME_CENTER);
      });
      if (!hook.includes(true)) continue;
      const tiles: DizmeTile[] = [];
      const walk = (i: number, node: number, touched: boolean, word: number, times: number, cross: number) => {
        if (tiles.length > 0 && touched && t.end[node] !== 0 && (i === DIZME_SIZE || board[cellOf(row, i)] === 0)) {
          const start = i - depth;
          if (depth > 1 && (start === 0 || board[cellOf(row, start - 1)] === 0))
            out.push({ tiles: [...tiles], points: word * times + cross + (tiles.length === DIZME_RACK ? DIZME_ALL_BONUS : 0), length: depth, rare: t.end[node] === 2 });
        }
        if (i === DIZME_SIZE) return;
        const cell = cellOf(row, i);
        const fixed = board[cell]!;
        if (fixed !== 0) {
          const n = childOf(t, node, cellLetter(fixed));
          if (n === 0) return;
          depth++;
          walk(i + 1, n, true, word + cellPoints(fixed), times, cross);
          depth--;
          return;
        }
        // Değecek yer kalmadıysa boşuna gezme.
        if (tiles.length >= rack.length || (!touched && !hook.includes(true, i))) return;
        const premium = DIZME_PREMIUM[cell]!;
        const letterTimes = premium === "h3" ? 3 : premium === "h2" ? 2 : 1;
        const wordTimes = premium === "k3" ? 3 : premium === "k2" ? 2 : 1;
        for (let n = t.first[node]!; n !== 0; n = t.next[n]!) {
          const letter = t.letter[n]!;
          if ((mask[cell]! & (1 << letter)) === 0) continue;
          const joker = have[letter] === 0;
          if (joker && have[JOKER] === 0) continue;
          have[joker ? JOKER : letter]!--;
          const points = joker ? 0 : letterPoints(letter) * letterTimes;
          tiles.push({ at: cell, letter, joker });
          depth++;
          walk(i + 1, n, touched || hook[i]!, word + points, times * wordTimes, cross + (sum[cell]! >= 0 ? (sum[cell]! + points) * wordTimes : 0));
          depth--;
          tiles.pop();
          have[joker ? JOKER : letter]!++;
        }
      };
      let depth = 0;
      for (let start = 0; start < DIZME_SIZE - 1; start++) if (start === 0 || board[cellOf(row, start - 1)] === 0) walk(start, 0, false, 0, 1, 0);
    }
  }
  return out;
}

const VOWELS = new Set([0, 5, 10, 11, 17, 18, 24, 25]);

/** Elde kalanın değeri: joker altın, tekrar ve ünlü/ünsüz dengesizliği kötü. */
function leave(rack: readonly number[], tiles: readonly DizmeTile[]): number {
  const left = [...rack];
  for (const t of tiles) left.splice(left.indexOf(t.joker ? JOKER : t.letter), 1);
  let v = 0;
  for (const l of left) v += l === JOKER ? 24 : letterPoints(l) >= 7 ? -5 : 0;
  v -= (left.length - new Set(left).size) * 2.5;
  const vowels = left.filter((l) => VOWELS.has(l)).length;
  const others = left.filter((l) => l !== JOKER && !VOWELS.has(l)).length;
  return v - Math.abs(vowels - others) * 1.5;
}

export function decideKelimeDizme(view: KelimeDizmeView, level: Level, random: () => number): KelimeDizmeMove {
  const all = findPlacements(view.board, view.rack);
  const give = (): KelimeDizmeMove => {
    if (view.bag < DIZME_SWAP_MIN) return { type: "pass" };
    // Joker kalır; en pahalı ve tekrar eden harfler gider.
    const letters = view.rack.filter((l, i) => l !== JOKER && (letterPoints(l) >= 4 || view.rack.indexOf(l) !== i || i % 2 === 0));
    return letters.length > 0 ? { type: "swap", letters } : { type: "pass" };
  };
  if (all.length === 0) return give();
  if (level === "hard") {
    const value = (p: Placement) => p.points + (view.bag > 0 ? leave(view.rack, p.tiles) : p.tiles.length === view.rack.length ? 30 : p.tiles.reduce((n, t) => n + letterPoints(t.letter), 0) * 0.5);
    let best = all[0]!;
    let bestValue = -Infinity;
    for (const p of all) {
      const v = value(p);
      if (v > bestValue) {
        best = p;
        bestValue = v;
      }
    }
    return { type: "place", tiles: best.tiles };
  }
  const common = all.filter((p) => !p.rare && (level === "medium" || p.length <= 5));
  const list = (common.length > 0 ? common : all).sort((a, b) => a.points - b.points);
  // Sıralı listede bir dilim: Kolay %25–60, Orta %75–97.
  const [from, to] = level === "easy" ? [0.25, 0.6] : [0.75, 0.97];
  return { type: "place", tiles: pickRandom(list.slice(Math.floor(list.length * from), Math.max(Math.floor(list.length * from) + 1, Math.ceil(list.length * to))), random).tiles };
}
