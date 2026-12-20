#!/usr/bin/env node
/**
 * Vitrin: bütün oyun masalarını üç ekran boyunda fotoğraflar ve tek sayfada gösterir.
 *
 *   npm run vitrin                 # hepsi (yaklaşık 1-2 dk)
 *   npm run vitrin -- okey pişti   # yalnız bu oyunlar; ötekiler önceki çalıştırmadan kalır
 *   npm run vitrin -- --acma       # sayfayı tarayıcıda açma
 *
 * Sonuç: apps/web/vitrin-sonuc/index.html. Bir önceki çalıştırmanın resimleri "onceki/" klasöründe
 * durur; sayfa değişen resimleri işaretler ve dokununca öncekini gösterir.
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const web = join(root, "apps/web");
const out = join(web, "vitrin-sonuc");
const now = join(out, "yeni");
const prev = join(out, "onceki");
const SIZES = [
  { id: "telefon", label: "Telefon (dikey)" },
  { id: "yatay", label: "Telefon (yatay)" },
  { id: "bilgisayar", label: "Bilgisayar" },
];

const args = process.argv.slice(2);
const noOpen = args.includes("--acma") || !!process.env.CI;
const filters = args.filter((a) => !a.startsWith("--"));

// Önceki çalıştırma "onceki/" olur. Yalnız bazı oyunlar çekilecekse ötekiler yeniye kopyalanır.
if (existsSync(now)) {
  rmSync(prev, { recursive: true, force: true });
  renameSync(now, prev);
}
mkdirSync(now, { recursive: true });
if (filters.length > 0 && existsSync(prev)) cpSync(prev, now, { recursive: true });

const grep = filters.length > 0 ? ["--grep", filters.map(escapeRegExp).join("|")] : [];
const run = spawnSync("npx", ["playwright", "test", "-c", "playwright.vitrin.config.ts", ...grep], {
  cwd: web,
  stdio: "inherit",
  env: { ...process.env, VITRIN_OUT: now },
});

const page = join(out, "index.html");
writeFileSync(page, gallery());
console.log(`\nVitrin: ${page}`);
if (!noOpen) spawnSync("open", [page]);
// Bazı resimler çekilemediyse de sayfa yazılır; çıkış kodu sorunu bildirir.
process.exit(run.status ?? 1);

function escapeRegExp(text) {
  // Playwright --grep büyük/küçük harfe duyarlı: "okey" de "Okey"i bulsun (ilk harf iki biçimde).
  const safe = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const first = safe[0];
  return `[${first.toLocaleLowerCase("tr")}${first.toLocaleUpperCase("tr")}]${safe.slice(1)}`;
}

function gallery() {
  /** "02_Okey_başta.png" → oyun "02_Okey", an "başta". */
  const shots = new Map();
  for (const size of SIZES) {
    const dir = join(now, size.id);
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".png")).sort()) {
      const [id, name, moment] = file.replace(/\.png$/, "").split("_");
      const key = `${id}_${name}`;
      if (!shots.has(key)) shots.set(key, { name, moments: new Map() });
      const moments = shots.get(key).moments;
      if (!moments.has(moment)) moments.set(moment, {});
      const before = join(prev, size.id, file);
      const state = !existsSync(before) ? "yeni" : readFileSync(before).equals(readFileSync(join(dir, file))) ? "aynı" : "değişti";
      moments.get(moment)[size.id] = { file: `${size.id}/${file}`, state };
    }
  }
  let total = 0;
  let changed = 0;
  const sections = [...[...shots.entries()].sort(([a], [b]) => a.localeCompare(b))].map(([, game]) => {
    const rows = [...game.moments.entries()].map(([moment, bySize]) => {
      const cells = SIZES.map((size) => {
        const shot = bySize[size.id];
        if (!shot) return `<figure class="shot ${size.id} empty"><figcaption>${size.label}: yok</figcaption></figure>`;
        total++;
        if (shot.state === "değişti") changed++;
        const badge = shot.state === "aynı" ? "" : `<span class="badge ${shot.state === "yeni" ? "new" : "diff"}">${shot.state}</span>`;
        const toggle = shot.state === "değişti" ? ` data-prev="onceki/${shot.file}" title="Dokun: önceki / şimdiki"` : "";
        return `<figure class="shot ${size.id}" data-state="${shot.state}"><img src="yeni/${shot.file}" data-now="yeni/${shot.file}"${toggle} loading="lazy" alt="${game.name}, ${moment}, ${size.label}"><figcaption>${size.label} ${badge}<a href="yeni/${shot.file}" target="_blank">büyüt</a></figcaption></figure>`;
      }).join("");
      return `<div class="row"><h3>${moment}</h3><div class="cells">${cells}</div></div>`;
    });
    return `<section><h2>${game.name}</h2>${rows.join("")}</section>`;
  });
  const when = new Date().toLocaleString("tr-TR");
  return `<!DOCTYPE html>
<html lang="tr"><head><meta charset="utf-8"><title>Oyunhane vitrini</title>
<style>
  body { margin: 0; font: 15px/1.4 system-ui, sans-serif; background: #1d2421; color: #eee; }
  header { position: sticky; top: 0; z-index: 1; background: #12201a; padding: 10px 20px; display: flex; gap: 20px; align-items: center; flex-wrap: wrap; box-shadow: 0 2px 6px #0008; }
  header h1 { font-size: 18px; margin: 0; }
  main { padding: 0 20px 40px; }
  section { border-bottom: 1px solid #fff2; padding: 12px 0; }
  h2 { margin: 8px 0; font-size: 20px; }
  h3 { margin: 4px 0; font-size: 13px; font-weight: normal; color: #bbb; }
  .cells { display: flex; gap: 14px; align-items: flex-start; flex-wrap: wrap; }
  figure { margin: 0; }
  img { display: block; border: 1px solid #fff3; border-radius: 6px; cursor: zoom-in; background: #000; }
  img[data-prev] { cursor: pointer; outline: 3px solid #e0a43a; }
  img.showing-prev { outline-color: #6aa9ff; }
  .telefon img { height: 420px; }
  .yatay img { height: 220px; }
  .bilgisayar img { height: 300px; }
  figcaption { font-size: 12px; color: #bbb; margin-top: 4px; display: flex; gap: 8px; align-items: center; }
  figcaption a { color: #9cc; }
  .badge { border-radius: 4px; padding: 0 6px; font-weight: 600; color: #111; }
  .badge.diff { background: #e0a43a; }
  .badge.new { background: #8fd18f; }
  body.only-changed figure[data-state="aynı"], body.only-changed .row:not(:has(figure[data-state="değişti"], figure[data-state="yeni"])),
  body.only-changed section:not(:has(figure[data-state="değişti"], figure[data-state="yeni"])) { display: none; }
</style></head>
<body>
<header>
  <h1>Oyunhane vitrini</h1>
  <span>${when} · ${total} resim · <b>${changed} değişti</b></span>
  <label><input type="checkbox" id="only"> Yalnız değişenler</label>
  <span style="color:#bbb">Turuncu çerçeveli resme dokun: önceki ile şimdiki arasında geçer (mavi = önceki).</span>
</header>
<main>${sections.join("\n")}</main>
<script>
  document.getElementById("only").addEventListener("change", (e) => document.body.classList.toggle("only-changed", e.target.checked));
  document.addEventListener("click", (e) => {
    const img = e.target.closest("img");
    if (!img) return;
    if (!img.dataset.prev) { window.open(img.src, "_blank"); return; }
    const prev = img.classList.toggle("showing-prev");
    img.src = prev ? img.dataset.prev : img.dataset.now;
  });
</script>
</body></html>
`;
}
