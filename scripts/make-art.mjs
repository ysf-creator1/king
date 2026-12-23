/**
 * Oyunhane ikonları ve menü resimleri: hepsi `design/source/oyunhane-ikon.png` (2048×2048) içinden
 * üretilir. Kaynak resim değişirse `npm run icons` ile yeniden çalıştırılır; çıktılar depoda durur.
 *
 *  - Ana ekran ikonları (180, 192, 512): resmin tamamı, dolgusuz. Maskelenen ikon da aynı resim:
 *    önemli öğeler ortadaki %80'lik dairenin içinde kalıyor.
 *  - Küçük ikon (sekme): resmin tamamı o boyda karışık göründüğü için yalnız kartların kesiti.
 *  - Menü resimleri (WebP): kart ve ıstaka kesitleri; tahta ve kelime bölümleri kendi çizimlerinden
 *    (`design/source/bolum-*.svg`).
 */
import { mkdir } from "node:fs/promises";
import { fileURLToPath, URL } from "node:url";
import sharp from "sharp";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const source = at("design/source/oyunhane-ikon.png");
const icons = at("apps/web/public/icons");
const art = at("apps/web/src/assets/art");

await Promise.all([mkdir(icons, { recursive: true }), mkdir(art, { recursive: true })]);

const png = { compressionLevel: 9, palette: true, quality: 92 };
for (const size of [180, 192, 512]) {
  await sharp(source).resize(size, size).png(png).toFile(`${icons}/oyunhane-${size}.png`);
}
await sharp(source).extract({ left: 235, top: 1335, width: 700, height: 700 }).resize(96, 96).png(png).toFile(`${icons}/favicon-96.png`);

const crops = {
  cards: { left: 250, top: 1350, width: 800, height: 600 },
  tiles: { left: 270, top: 60, width: 1360, height: 880 },
};
for (const [name, region] of Object.entries(crops)) {
  await sharp(source).extract(region).resize({ width: 640 }).webp({ quality: 82 }).toFile(`${art}/${name}.webp`);
}
for (const [name, file] of [["board", "bolum-tahta"], ["words", "bolum-kelime"]]) {
  await sharp(at(`design/source/${file}.svg`)).resize({ width: 640 }).webp({ quality: 82 }).toFile(`${art}/${name}.webp`);
}
