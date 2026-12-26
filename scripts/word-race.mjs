/**
 * Word Race sorularını üretir: `node scripts/word-race.mjs` → packages/games/src/wordrace/puzzles.ts
 *
 * İngilizce kelimeler, Türkçeleri, kategorileri ve seviyeleri `scripts/word-race-words.txt` içinde yazılıdır.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
/** Sıraları önemli: puzzles.ts'te harf ve rakam olarak yazılır (wordrace/view.ts ile aynı). */
const CATEGORIES = ["animals", "food", "nature", "home", "people", "feelings", "jobs", "school", "tech", "travel", "sports", "arts", "actions", "verbs", "describing", "adverbs", "pronouns", "prepositions", "linking", "society", "time", "countries", "phrases"];
const LEVELS = ["kids", "a1", "a2", "b1", "b2", "c1"];
const code = (category) => {
  const at = CATEGORIES.indexOf(category);
  if (at < 0) throw new Error(`Bilinmeyen kategori: ${category}`);
  return String.fromCharCode(97 + at);
};
const key = (w) => [...w.replace("_", "")].sort().join("");

const problems = [];
const asked = new Map();
const others = new Map();
const source = readFileSync(join(root, "scripts/word-race-words.txt"), "utf8").replace(/^#(?!#).*\n/gm, "");
for (const block of source.split(/^## /m).slice(1)) {
  const [head, ...lines] = block.split("\n");
  if (head.trim() === "others") {
    for (const line of lines) {
      const [word, ...rest] = line.trim().split(/\s+/);
      if (rest.length > 0) others.set(word, rest);
    }
    continue;
  }
  const [category, name] = head.trim().split(" ");
  const level = LEVELS.indexOf(name);
  if (level < 0) throw new Error(`Bilinmeyen seviye: ${head}`);
  for (const item of lines.join(" ").split(";").map((x) => x.trim()).filter(Boolean)) {
    const [word, ...rest] = item.split(/\s+/);
    const extra = rest.filter((x) => x.startsWith("+")).map((x) => x.slice(1));
    const meaning = rest.filter((x) => !x.startsWith("+")).join(" ");
    const parts = word.split("_");
    const size = parts.join("").length;
    const ok = /^[a-z_]+$/.test(word) && (parts.length === 1 ? size >= 3 && size <= 11 : parts.length === 2 && size >= 5 && size <= 12 && parts.every((p) => p.length >= 2 && p.length <= 9));
    if (!ok) problems.push(`${word}: biçim`);
    if (meaning === "" || /[=|~"\\]/.test(meaning)) problems.push(`${word}: anlam`);
    if (asked.has(word)) problems.push(`${word}: iki kez`);
    asked.set(word, { level, codes: [category, ...extra].map(code).join(""), meaning });
  }
}
for (const [word, list] of others) for (const o of list) if (!asked.has(word) || key(o) !== key(word)) problems.push(`others: ${word} ${o}`);
if (problems.length > 0) throw new Error(problems.join("\n"));

// Aynı harflerden kurulan tek kelimelerin (who / how) her biri sorulur ve hepsi doğru sayılır. İkili söz başka bir
// kelimeyle aynı harflerdense kolay olan sorulur.
const puzzles = new Map();
const letters = new Map();
for (const [word, info] of [...asked].sort((a, b) => a[1].level - b[1].level)) {
  const same = letters.get(key(word)) ?? [];
  if (same.length > 0 && [word, ...same].some((w) => w.includes("_"))) continue;
  letters.set(key(word), [...same, word]);
  puzzles.set(word, info);
}
for (const list of letters.values()) {
  const all = new Set(list.flatMap((w) => [w, ...(others.get(w) ?? [])]));
  for (const word of list) puzzles.get(word).answers = [word, ...[...all].filter((w) => w !== word)];
}
const groups = new Map();
for (const { level, codes, answers, meaning } of puzzles.values()) {
  const id = `${level}${codes}`;
  groups.set(id, [...(groups.get(id) ?? []), `${answers.join("/")}=${meaning}`]);
}
const data = [...groups].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, list]) => `${id}:${list.join("|")}`).join("~");
writeFileSync(
  join(root, "packages/games/src/wordrace/puzzles.ts"),
  `/**\n * Üretildi: \`node scripts/word-race.mjs\` (kaynak: scripts/word-race-words.txt), elle değiştirme.\n * "seviye+kategoriler:kelime/aynı harflerden öbürleri=Türkçesi|...~..." İki kelimeli sözde arası "_".\n */\nexport const WORD_RACE_DATA =\n  "${data}";\n`,
);
console.log(`${asked.size} kelime, ${puzzles.size} soru, ${Math.round(Buffer.byteLength(data) / 1024)} KB`);
