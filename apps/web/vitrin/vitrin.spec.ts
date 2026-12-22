import { expect, test, type Page } from "@playwright/test";
import { humanStep, openKing } from "../e2e/helpers";
import { GAMES, openGame, table } from "../e2e/tableGames";

/**
 * Vitrin: her oyunun masası, bilgisayara karşı, her ekran boyunda (proje: telefon, yatay, bilgisayar)
 * iki anda fotoğraflanır: masa açılınca ve birkaç hamle sonra. `npm run vitrin` bu dosyayı çalıştırır
 * ve resimleri tek sayfada (vitrin-sonuc/index.html) önceki çalıştırmayla yan yana gösterir.
 *
 * Dağıtımlar sabit tohumla gelir (Math.random ve crypto.getRandomValues tohumlu): iki çalıştırmada
 * aynı eller çıkar, böylece değişen ekranlar "değişti" diye işaretlenebilir.
 */

const OUT = process.env.VITRIN_OUT ?? "vitrin-sonuc/yeni";
/** Kaç insan hamlesinden sonra ikinci resim çekilir. */
const STEPS = 6;

test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("king.settings", JSON.stringify({ speed: "instant" }));
    let s = 20261220;
    const next = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    Math.random = next;
    crypto.getRandomValues = <T extends ArrayBufferView | null>(array: T): T => {
      if (array) {
        const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(next() * 256);
      }
      return array;
    };
  });
});

async function shoot(page: Page, project: string, file: string): Promise<void> {
  // Uçuşlar ve bot hamleleri dursun.
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${project}/${file}.png` });
}

test("00_Ana ekran", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Oyunhane" })).toBeVisible();
  await shoot(page, info.project.name, "00_Ana ekran_menü");
});

test("01_King", async ({ page }, info) => {
  await page.goto("/");
  await openKing(page);
  await page.getByRole("button", { name: "Masa ayarları" }).click();
  await page.getByRole("button", { name: "Oyunu başlat" }).click();
  await expect(page.getByRole("group", { name: "Elin" })).toBeVisible();
  await shoot(page, info.project.name, "01_King_başta");
  for (let i = 0; i < 4; i++) await humanStep(page);
  await shoot(page, info.project.name, "01_King_oyunda");
  // İkinci elin ortası: plakalarda alınan/en çok ve el içi puan görünsün.
  test.setTimeout(60_000);
  for (let i = 0; i < 40 && !(await humanStep(page)); i++);
  await page.getByRole("button", { name: "Sonraki el" }).click();
  for (let i = 0; i < 4; i++) await humanStep(page);
  await shoot(page, info.project.name, "01_King_ikinci el");
});

GAMES.forEach((game, i) => {
  const id = String(i + 2).padStart(2, "0");
  test(`${id}_${game.name}`, async ({ page }, info) => {
    test.setTimeout(60_000);
    await page.goto("/");
    await openGame(page, game);
    await page.getByRole("button", { name: /^Oyna/ }).click();
    await expect(table(page)).toBeVisible();
    await shoot(page, info.project.name, `${id}_${game.name}_başta`);
    for (let n = 0; n < STEPS; n++) {
      await game.step(page);
      await page.waitForTimeout(150);
    }
    await shoot(page, info.project.name, `${id}_${game.name}_oyunda`);
  });
});
