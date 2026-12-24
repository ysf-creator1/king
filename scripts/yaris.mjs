/**
 * Kelime Yarışı sorularını üretir: `node scripts/yaris.mjs` → packages/games/src/kelimeyarisi/puzzles.ts
 *
 * Kelimeler, kategorileri ve seviyeleri `scripts/yaris-kelimeleri.txt` içinde elle yazılıdır; betik aynı harflerden
 * kurulan öbür doğru cevapları oyunun sözlüğünden (`words/data.ts`) bulur.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
/** Kategori → puzzles.ts'teki harfi (bank.ts ile aynı). */
const CODES = { cocuk: "c", nostalji: "o", mutfak: "m", hayvan: "h", doga: "d", ev: "e", insan: "i", meslek: "p", okul: "k", bilim: "b", yol: "y", spor: "t", sanat: "z", yer: "l", deyim: "x", eylem: "v", sifat: "s", isim: "n" };
const LEVELS = ["kolay", "orta", "zor", "ekstra"];

/** Sözlük (sıkıştırma: dictionary.ts → registerWords). */
const packed = readFileSync(join(root, "packages/games/src/words/data.ts"), "utf8").split('"')[1];
const words = [];
let last = "";
for (const [, head, rest] of packed.matchAll(/([A-Z])([^A-Z-]*)-?/g)) {
  last = last.slice(0, head.charCodeAt(0) - 65) + rest;
  words.push(last);
}
const key = (w) => [...w.replace("_", "")].sort().join("");
const byKey = new Map();
for (const w of words) if (w.length >= 4 && w.length <= 11) byKey.set(key(w), [...(byKey.get(key(w)) ?? []), w]);

const problems = [];
const asked = new Map();
let section = null;
for (const line of readFileSync(join(root, "scripts/yaris-kelimeleri.txt"), "utf8").split("\n")) {
  if (line.startsWith("## ")) {
    const [category, level] = line.slice(3).trim().split(" ");
    section = { code: CODES[category], level: LEVELS.indexOf(level) };
    if (!section.code || section.level < 0) throw new Error(`Bilinmeyen bölüm: ${line}`);
    continue;
  }
  if (line.startsWith("#")) continue;
  for (const w of line.split(/\s+/).filter(Boolean)) {
    const parts = w.split("_");
    const size = parts.join("").length;
    const ok = /^[abcçdefgğhıijklmnoöprsştuüvyz_]+$/.test(w) && (parts.length === 1 ? size >= 4 && size <= 11 : parts.length === 2 && size >= 5 && size <= 12 && parts.every((p) => p.length >= 2 && p.length <= 9));
    if (!ok) {
      problems.push(`${w}: biçim`);
      continue;
    }
    const old = asked.get(w);
    if (!old) asked.set(w, { level: section.level, codes: section.code });
    else if (old.level !== section.level) problems.push(`${w}: iki ayrı seviye`);
    else if (!old.codes.includes(section.code)) old.codes += section.code;
  }
}
if (problems.length > 0) throw new Error(problems.join("\n"));

// Aynı harflerden iki soru varsa önce yazılan sorulur; öbürü (ikili değilse) doğru cevap sayılır.
const puzzles = new Map();
for (const [w, info] of asked) {
  const same = puzzles.get(key(w));
  if (!same) puzzles.set(key(w), { ...info, answers: [w, ...(w.includes("_") ? [] : (byKey.get(key(w)) ?? []).filter((x) => x !== w))] });
  else if (!w.includes("_") && !same.answers[0].includes("_") && !same.answers.includes(w)) same.answers.push(w);
}
const groups = new Map();
for (const { level, codes, answers } of puzzles.values()) {
  const id = `${level}${codes}`;
  groups.set(id, [...(groups.get(id) ?? []), answers.join("/")]);
}
const data = [...groups].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, list]) => `${id}:${list.join(" ")}`).join(";");
writeFileSync(
  join(root, "packages/games/src/kelimeyarisi/puzzles.ts"),
  `/**\n * Üretildi: \`node scripts/yaris.mjs\` (kaynak: scripts/yaris-kelimeleri.txt), elle değiştirme.\n * "seviye+kategoriler:kelime kelime/aynı harflerden öbür kelimeler;..." İkili kelimede arası "_".\n */\nexport const PUZZLE_DATA =\n  "${data}";\n`,
);
console.log(`${asked.size} kelime, ${puzzles.size} soru, ${Math.round(data.length / 1024)} KB`);
