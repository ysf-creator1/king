import { expect, test, type Page } from "@playwright/test";
import { DOMINO_CORNER, saveTable } from "./finishing";
import { humanStep, openKing } from "./helpers";
import { GAMES, openGame, table } from "./tableGames";

/**
 * Açık puan tablosu hiçbir yazının ya da resmin üstüne binmez (Scoreboard.tsx → OCCUPIED, `data-solid`).
 * Uçan kart gibi geçici çakışma sayılmaz: tablo en geç iki ölçümde (1,4 sn) yer değiştirir ya da kürsüye döner.
 */
const PHONE = { width: 360, height: 740 };
const DESKTOP = { width: 1440, height: 900 };
const STEPS = 5;

/** Tablonun altında kalan görünür öğeler. Tablodan kat kat büyük olanlar (zemin, oyun alanı) arka plandır. */
function covered(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const board = document.querySelector<HTMLElement>('[data-scoreboard="table"]');
    if (!board || board.style.visibility === "hidden" || document.querySelector('[role="dialog"]')) return [];
    const b = board.getBoundingClientRect();
    const hit = (r: DOMRect) => Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1;
    const out: string[] = [];
    for (const el of document.querySelectorAll("main *")) {
      const r = el.getBoundingClientRect();
      if (r.width <= 2 || r.height <= 2 || el.closest('[data-scoreboard], [data-testid^="reaction"]:not([data-testid="reaction-buttons"])') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const style = getComputedStyle(el);
      const written = ["::before", "::after"].some((p) => !["none", "normal", '""'].includes(getComputedStyle(el, p).content));
      const drawn = el instanceof SVGGeometryElement || el instanceof HTMLImageElement || style.backgroundImage !== "none" || style.backgroundColor !== "rgba(0, 0, 0, 0)";
      let over = (written || drawn) && r.width * r.height < 4 * b.width * b.height && hit(r);
      for (const node of el.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        over ||= [...range.getClientRects()].some(hit);
      }
      if (over) out.push(`${el.tagName}.${el.getAttribute("class")} "${el.textContent?.slice(0, 20)}"`);
    }
    return out;
  });
}

const expectClear = (page: Page) => expect.poll(() => covered(page), { timeout: 5_000, intervals: [100, 300] }).toEqual([]);

async function watch(page: Page, step: () => Promise<unknown>): Promise<void> {
  // İlk ölçüm 60 ms'de: tablo ya köşede ya kürsüde.
  await expect(page.locator('[data-scoreboard="icon"], [data-scoreboard="table"]:not([style*="hidden"])')).toBeVisible();
  for (let i = 0; i < STEPS; i++) {
    await expectClear(page);
    await step();
  }
  await expectClear(page);
  await page.setViewportSize(DESKTOP);
  await page.waitForTimeout(800);
  await expectClear(page);
}

test.use({ viewport: PHONE, reducedMotion: "reduce" });
test.beforeEach(async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => localStorage.setItem("king.settings", JSON.stringify({ speed: "instant" })));
  await page.goto("/");
});

test("King: puan tablosu bir şeyin üstüne binmez", async ({ page }) => {
  await openKing(page);
  await page.getByRole("button", { name: "Masa ayarları" }).click();
  await page.getByRole("button", { name: "Oyunu başlat" }).click();
  await expect(page.getByRole("group", { name: "Elin" })).toBeVisible();
  await watch(page, () => humanStep(page));
});

// Kelime yarışlarının kendi sıralaması var.
for (const game of GAMES.filter((g) => g.name !== "Kelime Yarışı" && g.name !== "Word Race"))
  test(`${game.name}: puan tablosu bir şeyin üstüne binmez`, async ({ page }) => {
    await openGame(page, game);
    await page.getByRole("button", { name: /^Oyna/ }).click();
    await expect(table(page)).toBeVisible();
    test.skip((await page.locator("[data-scoreboard]").count()) === 0, "Bu ayarla puan tablosu yok (tek oyunluk maç).");
    await watch(page, () => game.step(page));
  });

test("Domino: taş seçilince zincirin ucunda çıkan işaret tablonun altında kalmaz", async ({ page }) => {
  await saveTable(page, DOMINO_CORNER);
  await page.goto("/");
  await page.getByRole("button", { name: /Devam et/ }).first().click();
  await expect(page.locator('[data-scoreboard="table"]:not([style*="hidden"])')).toBeVisible();
  await page.getByRole("button", { name: /, uyuyor$/ }).first().click();
  await expect(page.getByRole("button", { name: /^(Sol|Sağ) uca koy$/ }).first()).toBeVisible();
  await expectClear(page);
});
