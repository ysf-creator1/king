/**
 * Kelime oyunlarının sözlüğünü üretir: `node scripts/sozluk.mjs <kaynak klasörü>`
 *
 * Kaynak klasöründe olması gerekenler (depoya konmaz):
 * - master-dictionary.dict, non-tdk.dict: Zemberek-NLP (Apache-2.0), kelime kökleri
 * - tr_TR.dic: hunspell-tr (MPL-2.0); yalnız süzgeç: kuralla türetilen kelime (kitaplık, geliş) burada da varsa alınır
 *
 * Çıktı: packages/games/src/words/data.ts (sıkıştırılmış sözlük) ve kelimeyarisi/puzzles.ts (sorular ve eş dizilişleri).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = process.argv[2];
if (!source) throw new Error("Kaynak klasörü verilmedi: node scripts/sozluk.mjs <klasör>");
const lines = (name) => readFileSync(join(source, name), "utf8").split("\n");

const LETTERS = /^[abcçdefgğhıijklmnoöprsştuüvyz]{2,15}$/;
const plain = (w) => w.replaceAll("â", "a").replaceAll("î", "i").replaceAll("û", "u");
/** Oyunda yeri olmayan kaba kelimeler (ve türevleri). */
const RUDE = /^(am|amcık|ammak|sik|sikmek|sikiş|sikişmek|siktir|yarak|yarrak|taşak|göt|götlük|götlek|orospu|orospuluk|kahpe|kahpelik|kaltak|kaltaklık|fahişe|fahişelik|ibne|ibnelik|puşt|puştluk|pezevenk|pezevenklik|kavat|kavatlık|piç|piçlik|sıçmak|sıçış|sıçma|bok|boklu|bokluk|boklamak|boklama|gavat|dalyarak|dallama|sürtük|sürtüklük|oğlancı|oğlancılık|kancık|kancıklık|döl|dıngıl|meme|osurmak|osuruk|osuruş|osurma|zampara|zamparalık|godoş|godoşluk|kerhane|kerhaneci|genelev|zenci|çingenelik|gerzek|geri zekalı|kaşar|kaşarlık|otuzbir|abazan|abazanlık|dildo|vajina|penis|vibratör|seks|seksi|sevişmek|sevişme|tecavüz|ırz)$/;

const attested = new Set();
for (const line of lines("tr_TR.dic")) attested.add(plain(line.split("/")[0].trim()));

const words = new Map();
const add = (w) => {
  if (LETTERS.test(w) && /[aeıioöuü]/.test(w) && !RUDE.test(w)) words.set(w, attested.has(w));
};
const verbs = [];
const nouns = [];
for (const file of ["master-dictionary.dict", "non-tdk.dict"])
  for (const line of lines(file)) {
    const m = /^(\S+)(?:\s+\[(.*)\])?\s*$/.exec(line.trim());
    if (!m) continue;
    const [, raw, meta = ""] = m;
    // Kısaltma, özel ad, ek ve soru eki değil.
    if (/P:\s*(Punc|Abbrv|Prop|Ques)|Abbrv|Prop/.test(meta) || raw !== raw.toLocaleLowerCase("tr")) continue;
    const w = plain(raw);
    // Ünsüzle biten kısa kısaltmalar (abd, abs) kelime değil.
    if (!LETTERS.test(w)) continue;
    if (/^(abd|abs|bk|vb|vs|vd|dna|rna|macintosh|ooo|aaa|zenci)$/.test(w)) continue;
    add(w);
    if (/(mak|mek)$/.test(w) && w.length > 4) verbs.push(w.slice(0, -3));
    else nouns.push(w);
  }

const lastVowel = (w) => [...w].reverse().find((ch) => "aeıioöuü".includes(ch));
const four = { a: "ı", ı: "ı", e: "i", i: "i", o: "u", u: "u", ö: "ü", ü: "ü" };
const derive = (w) => {
  if (LETTERS.test(w) && attested.has(w)) add(w);
};
const HARD = "fstkçşhp";
for (const w of nouns) {
  const v = lastVowel(w);
  if (!v) continue;
  const i = four[v];
  const c = HARD.includes(w.at(-1)) ? "ç" : "c";
  for (const suffix of [`l${i}k`, `l${i}`, `s${i}z`, `${c}${i}`, `s${i}zl${i}k`, `${c}${i}l${i}k`, `l${i}l${i}k`]) derive(w + suffix);
}
for (const stem of verbs) {
  const v = lastVowel(stem);
  if (!v) continue;
  const i = four[v];
  const vowelEnd = "aeıioöuü".includes(stem.at(-1));
  derive(stem + ("aıou".includes(v) ? "ma" : "me"));
  derive(stem + (vowelEnd ? "y" : "") + `${i}ş`);
}

// Türetme kuralının ulaşamadığı, herkesin bildiği birkaç kelime.
for (const w of ["gidiş", "internet", "saatçi", "anahtarcı", "okçuluk", "dönüş", "yiyiş"]) words.set(w, true);

const sorted = [...words.keys()].sort();
let data = "";
let last = "";
for (const w of sorted) {
  let same = 0;
  while (same < last.length && last[same] === w[same]) same++;
  // Büyük harf: önceki kelimeyle ortak harf sayısı (A = 0). Sondaki "-": seyrek kelime.
  data += String.fromCharCode(65 + same) + w.slice(same) + (words.get(w) ? "" : "-");
  last = w;
}
writeFileSync(
  join(root, "packages/games/src/words/data.ts"),
  `/** Üretildi: \`node scripts/sozluk.mjs\` (elle değiştirme). ${sorted.length} kelime; kaynak ve lisans: KAYNAK.md. */\nexport const WORD_DATA =\n  "${data}";\n`,
);

const key = (w) => [...w].sort().join("");
const byKey = new Map();
for (const w of sorted) byKey.set(key(w), [...(byKey.get(key(w)) ?? []), w]);
const asked = [...new Set(readFileSync(join(root, "scripts/yaris-kelimeleri.txt"), "utf8").split("\n").filter((l) => !l.startsWith("#")).join(" ").split(/\s+/).filter((w) => w.length >= 4 && w.length <= 9))];
const missing = asked.filter((w) => !words.has(w));
if (missing.length > 0) console.log("Sözlükte yok (soru olmaz):", missing.join(" "));
// Aynı harflerden iki soru varsa biri yeter; öbürü zaten doğru cevap sayılır.
const groups = new Map();
for (const w of asked.filter((x) => words.has(x))) if (!groups.has(key(w))) groups.set(key(w), [w, ...byKey.get(key(w)).filter((x) => x !== w)]);
const puzzles = [...groups.values()].sort((a, b) => a[0].length - b[0].length || (a[0] < b[0] ? -1 : 1));
writeFileSync(
  join(root, "packages/games/src/kelimeyarisi/puzzles.ts"),
  `/**\n * Üretildi: \`node scripts/sozluk.mjs\` (sorular: scripts/yaris-kelimeleri.txt). "kelime" ya da "kelime/aynı harflerden öbür kelimeler".\n */\nexport const PUZZLE_DATA =\n  "${puzzles.map((p) => p.join("/")).join(" ")}";\n`,
);
const by = {};
for (const p of puzzles) by[p[0].length] = (by[p[0].length] ?? 0) + 1;
console.log(`${sorted.length} kelime (${Math.round(data.length / 1024)} KB), ${puzzles.length} soru, uzunluklar`, by);
