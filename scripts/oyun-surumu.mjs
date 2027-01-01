/**
 * Her oyunun kural sürümünü (8 haneli özet) üretir: `packages/protocol/src/gameVersions.ts`.
 * Uygulama ile sunucu aynı oyunu farklı kuralla oynamasın diye odaya girerken karşılaştırılır.
 *
 * Özet, oyunun kendi klasörü (yapay zekâ ve testler hariç) ile ortak parçalardan (core.ts, cards/,
 * tiles/) çıkar; King için motor (`packages/engine/src`). Yapay zekâ değişikliği sürümü değiştirmez.
 *
 * Kullanım: `node scripts/oyun-surumu.mjs` (yazar) · `--denetle` (eskiyse hata verir).
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const games = join(root, "packages/games/src");
const OUT = join(root, "packages/protocol/src/gameVersions.ts");

/** Oyun kimliği → klasör. */
export const GAME_DIRS = {
  king: null,
  okey: "okey",
  yuzBir: "yuzbir",
  batak: "batak",
  tavla: "tavla",
  pisti: "pisti",
  pisYedili: "pisyedili",
  papazKimde: "papaz",
  ucBesSekiz: "ucbessekiz",
  turnuvaTavla: "tavla",
  kizTavlasi: "kiz",
  perisan: "perisan",
  dama: "dama",
  satranc: "satranc",
  domino: "domino",
  kastet: "kastet",
  kelimeDizme: "kelimedizme",
  kelimeYarisi: "kelimeyarisi",
  ucluBatak: "uclubatak",
  wordRace: "wordrace",
  // yeni-oyun: klasör
};

/** Kendi klasörü dışında kuralı belirleyen klasörler (sözlük değişirse kelime oyununun sürümü değişir). */
const EXTRA_DIRS = { kelimeDizme: ["words"], wordRace: ["kelimeyarisi"] };

function files(dir) {
  return readdirSync(dir)
    .flatMap((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory() ? files(path) : [path];
    })
    .filter((path) => path.endsWith(".ts") && !path.endsWith(".test.ts") && !/[/\\]ai([/\\][^/\\]+)?\.ts$/.test(path));
}

function digest(paths) {
  const hash = createHash("sha256");
  for (const path of [...paths].sort()) {
    hash.update(relative(root, path).replaceAll("\\", "/"));
    hash.update(readFileSync(path, "utf8").replace(/\r\n/g, "\n"));
  }
  return hash.digest("hex").slice(0, 8);
}

export function gameVersions() {
  const shared = [join(games, "core.ts"), ...files(join(games, "cards")), ...files(join(games, "tiles"))];
  return Object.fromEntries(
    Object.entries(GAME_DIRS).map(([id, dir]) => [id, dir === null ? digest(files(join(root, "packages/engine/src"))) : digest([...shared, ...files(join(games, dir)), ...(EXTRA_DIRS[id] ?? []).flatMap((d) => files(join(games, d)))])]),
  );
}

export function render(versions) {
  const lines = Object.entries(versions).map(([id, v]) => `  ${id}: "${v}",`);
  return `/** Üretildi: \`node scripts/oyun-surumu.mjs\` (elle değiştirme). Oyunların kural sürümü; bkz. betik. */
import type { GameKind } from "./lobby.js";

export const GAME_VERSIONS: Readonly<Record<GameKind, string>> = {
${lines.join("\n")}
};
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = render(gameVersions());
  let old = "";
  try {
    old = readFileSync(OUT, "utf8");
  } catch {
    // ilk kez
  }
  if (process.argv.includes("--denetle")) {
    if (old !== text) {
      console.error("Oyun sürümleri eski: `node scripts/oyun-surumu.mjs` çalıştır.");
      process.exit(1);
    }
  } else if (old !== text) {
    writeFileSync(OUT, text);
    console.log("Oyun sürümleri güncellendi.");
  }
}
