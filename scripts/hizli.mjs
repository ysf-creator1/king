#!/usr/bin/env node
/**
 * Kısa test: üzerinde çalışılan oyunun testleri. Tam takım (`npm run check` + `npm run test:e2e`,
 * yaklaşık 5 dk) yalnız yayından önce bir kez çalışır.
 *
 *   npm run hizli -- okey            # lint + tip + Okey birim testleri + Okey'in 3 masa testi
 *   npm run hizli -- pisti batak     # birden çok oyun
 *   npm run hizli -- okey --masasiz  # tarayıcı testleri olmadan (birkaç saniye)
 *   npm run hizli -- ortak           # ortak masa parçaları: bütün oyunların birim testleri (tarayıcı testi yok)
 *
 * Ortak bir dosyaya (masa, kart, taş, ayarlar, sunucu) dokunulduysa kısa test yetmez: tam takım çalışır.
 */
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Oyunun birim testleri (kökten) ve tarayıcı testinin süzgeci (`tables.spec.ts` başlığı ya da dosya). */
const COMMON_TABLE = ["apps/web/src/screens/tables", "apps/web/src/tables"];
const GAMES = {
  king: { tests: ["packages/engine", "packages/ai", "apps/web/src/game", "apps/web/src/screens/table"], e2e: ["e2e/game.spec.ts"] },
  okey: { tests: ["packages/games/test/okey.test.ts", "packages/games/test/rack.test.ts", "packages/games/test/solver.test.ts", ...COMMON_TABLE], grep: "Okey" },
  101: { tests: ["packages/games/test/yuzbir.test.ts", "packages/games/test/rack.test.ts", "packages/games/test/solver.test.ts", ...COMMON_TABLE], grep: "101" },
  batak: { tests: ["packages/games/test/batak.test.ts", ...COMMON_TABLE], grep: "Batak" },
  tavla: { tests: ["packages/games/test/tavla.test.ts", ...COMMON_TABLE], grep: "Tavla" },
  turnuva: { tests: ["packages/games/test/turnuva.test.ts", "packages/games/test/tavla.test.ts", ...COMMON_TABLE], grep: "Turnuva tavlası" },
  // Pasif oyun (catalog.ts): menüde yok, tarayıcı testi de yok.
  kiz: { tests: ["packages/games/test/kiz.test.ts", ...COMMON_TABLE] },
  pisti: { tests: ["packages/games/test/pisti.test.ts", ...COMMON_TABLE], grep: "Pişti" },
  pisyedili: { tests: ["packages/games/test/pisyedili.test.ts", ...COMMON_TABLE], grep: "Pis Yedili" },
  papaz: { tests: ["packages/games/test/papaz.test.ts", ...COMMON_TABLE], grep: "Papaz Kimde" },
  358: { tests: ["packages/games/test/ucbessekiz.test.ts", ...COMMON_TABLE], grep: "3-5-8" },
  perisan: { tests: ["packages/games/test/perisan.test.ts", ...COMMON_TABLE], grep: "Perişan" },
  dama: { tests: ["packages/games/test/dama.test.ts", ...COMMON_TABLE], grep: "Dama" },
  satranc: { tests: ["packages/games/test/satranc.test.ts", ...COMMON_TABLE], grep: "Satranç" },
  domino: { tests: ["packages/games/test/domino.test.ts", ...COMMON_TABLE], grep: "Domino" },
  kastet: { tests: ["packages/games/test/kastet.test.ts", ...COMMON_TABLE], grep: "Kastet" },
  kelimedizme: { tests: ["packages/games/test/kelimedizme.test.ts", ...COMMON_TABLE], grep: "Kelime Dizmece" },
  kelimeyarisi: { tests: ["packages/games/test/kelimeyarisi.test.ts", ...COMMON_TABLE], grep: "Kelime Yarışı" },
  uclubatak: { tests: ["packages/games/test/uclubatak.test.ts", ...COMMON_TABLE], grep: "Gömmeli Batak" },
  wordrace: { tests: ["packages/games/test/wordrace.test.ts", "packages/games/test/kelimeyarisi.test.ts", ...COMMON_TABLE], grep: "Word Race" },
  // yeni-oyun: kısa test
  ortak: { tests: ["packages/games", ...COMMON_TABLE, "apps/web/src/components", "apps/web/src/theme"] },
};
/** Yazılışı farklı adlar. */
const ALIASES = { yuzbir: "101", "yüzbir": "101", "pişti": "pisti", "pis-yedili": "pisyedili", "kız": "kiz", ucbessekiz: "358", "3-5-8": "358", turnuvatavlasi: "turnuva" };

const args = process.argv.slice(2);
const noTable = args.includes("--masasiz");
const names = args.filter((a) => !a.startsWith("--")).map((a) => ALIASES[a.toLocaleLowerCase("tr")] ?? a.toLocaleLowerCase("tr"));
const unknown = names.filter((n) => !(n in GAMES));
if (names.length === 0 || unknown.length > 0) {
  if (unknown.length > 0) console.error(`Bilinmeyen: ${unknown.join(", ")}`);
  console.error(`Kullanım: npm run hizli -- <oyun...> [--masasiz]\nOyunlar: ${Object.keys(GAMES).join(", ")}`);
  process.exit(2);
}

const picked = names.map((n) => GAMES[n]);
// Oyun kuralı değiştiyse sürüm özeti de güncellensin (uygulama ile sunucu karşılaştırır).
spawnSync(process.execPath, [join(root, "scripts/oyun-surumu.mjs")], { stdio: "inherit" });
const tests = [...new Set(picked.flatMap((g) => g.tests))];
const greps = picked.flatMap((g) => (g.grep ? [g.grep] : []));
const files = picked.flatMap((g) => g.e2e ?? []);

const steps = [
  ["Kod denetimi", "npm", ["run", "lint"], root],
  ["Tip denetimi", "npm", ["run", "typecheck"], root],
  ["Birim testleri", "npx", ["vitest", "run", ...tests], root],
];
if (!noTable) {
  // Başlıklar "› Okey ›" biçiminde: boşluklu süzgeç "Tavla"yı "Kız tavlası"ndan ayırır.
  if (greps.length > 0) steps.push(["Masa testleri", "npx", ["playwright", "test", "e2e/tables.spec.ts", "--grep", greps.map((g) => ` ${g} `).join("|")], join(root, "apps/web")]);
  if (files.length > 0) steps.push(["Masa testleri (King)", "npx", ["playwright", "test", ...files], join(root, "apps/web")]);
}

const started = Date.now();
for (const [label, cmd, cmdArgs, cwd] of steps) {
  console.log(`\n▶ ${label}`);
  const t = Date.now();
  const run = spawnSync(cmd, cmdArgs, { cwd, stdio: "inherit" });
  if (run.status !== 0) {
    console.error(`\n✖ ${label} geçmedi (${seconds(t)} sn).`);
    process.exit(run.status ?? 1);
  }
  console.log(`✓ ${label} (${seconds(t)} sn)`);
}
console.log(`\nKısa test geçti: ${seconds(started)} sn. Yayından önce tam takım: npm run check && npm run test:e2e`);

function seconds(since) {
  return Math.round((Date.now() - since) / 1000);
}
