/**
 * Türkçe sözlük (kelime oyunları). Veri büyük olduğu için ayrı pakettedir (`@king/games/words`): onu içeri alan
 * taraf sözlüğü buraya kaydeder, motor ve yapay zekâ buradan okur.
 */
export const ALPHABET = "abcçdefgğhıijklmnoöprsştuüvyz";
export const LETTER_COUNT = 29;
const INDEX = new Map([...ALPHABET].map((ch, i) => [ch, i]));

/** Harflerin sırası (0–28); alfabede olmayan harf −1. */
export const letterIndex = (ch: string): number => INDEX.get(ch) ?? -1;
export const wordOf = (letters: readonly number[]): string => letters.map((l) => ALPHABET[l]!).join("");
export const upperTr = (word: string): string => word.toLocaleUpperCase("tr");

/** Ön ek ağacı: düğüm 0 kök. `first` ilk çocuk, `next` sonraki kardeş (0: yok). `end`: 1 kelime, 2 seyrek kelime. */
export interface Trie {
  readonly letter: Int8Array;
  readonly first: Int32Array;
  readonly next: Int32Array;
  readonly end: Int8Array;
}

let trie: Trie | null = null;
let waiting: (() => void)[] = [];

/** Sıkıştırılmış veriyi açar: büyük harf ortak ön ek uzunluğu, ardından yeni harfler, "-" seyrek kelime. */
export function registerWords(data: string): void {
  if (trie) return;
  const size = data.length + 1;
  const t: Trie = { letter: new Int8Array(size), first: new Int32Array(size), next: new Int32Array(size), end: new Int8Array(size) };
  /** Şu anki kelimenin düğümleri ve her düğümün son çocuğu. */
  const path = new Int32Array(24);
  const last = new Int32Array(size);
  let count = 1;
  let depth = 0;
  for (let i = 0; i < data.length; i++) {
    const code = data.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      if (depth > 0) t.end[path[depth]!]! ||= 1;
      depth = code - 65;
    } else if (code === 45) t.end[path[depth]!] = 2;
    else {
      const parent = path[depth]!;
      const node = count++;
      t.letter[node] = letterIndex(data[i]!);
      if (last[parent] === 0) t.first[parent] = node;
      else t.next[last[parent]!] = node;
      last[parent] = node;
      path[++depth] = node;
    }
  }
  if (depth > 0) t.end[path[depth]!]! ||= 1;
  trie = t;
  for (const go of waiting) go();
  waiting = [];
}

export const wordsReady = (): boolean => trie !== null;
/** Sözlük kaydedilince çözülür (hemen de olabilir). */
export const whenWords = (): Promise<void> => (trie ? Promise.resolve() : new Promise((resolve) => waiting.push(resolve)));

export function wordTrie(): Trie {
  if (!trie) throw new Error("Sözlük yüklenmedi: @king/games/words içeri alınmalı");
  return trie;
}

/** Harften çocuğa; yoksa 0. */
export function childOf(t: Trie, node: number, letter: number): number {
  for (let c = t.first[node]!; c !== 0; c = t.next[c]!) if (t.letter[c] === letter) return c;
  return 0;
}

export function isWord(word: string): boolean {
  const t = wordTrie();
  let node = 0;
  for (const ch of word) {
    node = childOf(t, node, letterIndex(ch));
    if (node === 0) return false;
  }
  return t.end[node] !== 0;
}
