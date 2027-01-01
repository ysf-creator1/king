/** Eğitilen ağı pakete yazar: `npm run tavla-agirlik -w @king/games -- KLASÖR` → `src/tavla/ai/weights.ts`. */
import { readFileSync, writeFileSync } from "node:fs";
import console from "node:console";
import process from "node:process";
import { URL } from "node:url";

const dir = process.argv[2];
const { hidden, race } = JSON.parse(readFileSync(`${dir}/ayar.json`, "utf8"));
const w = new Float32Array(readFileSync(`${dir}/agirlik.bin`).buffer.slice(0));
const CODE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
// Tek tük çok büyük ağırlık ölçeği bozmasın diye sınır, en büyüğü.
const range = Number(w.reduce((m, x) => Math.max(m, Math.abs(x)), 0).toFixed(4)) + 0.0001;
let text = "";
for (const x of w) {
  const n = Math.round((x / range + 1) * 2047);
  text += CODE[n >> 6] + CODE[n & 63];
}
const out = process.argv[3] ?? new URL("../src/tavla/ai/weights.ts", import.meta.url);
writeFileSync(
  out,
  `/** Üretildi: \`scripts/tavla-egit.ts\` ve \`scripts/tavla-agirlik.mjs\` (elle değiştirme). Tavla ağının ağırlıkları. */
export const HIDDEN = ${hidden};
export const RACE_HIDDEN = ${race};
export const RANGE = ${range};
export const WEIGHTS =
  "${text}";
`,
);
console.log(`${w.length} ağırlık, sınır ±${range}, ${(text.length / 1024).toFixed(0)} KB`);
