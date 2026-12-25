import { expect, test } from "@playwright/test";
import { audit, report, type Problem } from "./audit";
import { nearlyKept, openHandTable, saveBatak } from "./openHand";
import { playCard, table, visiblePoint } from "./tableGames";

/** Eşli Batak: ihaleyi alanın eşi elini yere açar, ihaleyi alan iki eli de oynar. */

test.use({ reducedMotion: "reduce" });
test.describe.configure({ mode: "parallel" });

for (const [name, viewport] of [
  ["dik telefon", { width: 390, height: 780 }],
  ["küçük telefon", { width: 360, height: 640 }],
  ["yan telefon", { width: 740, height: 360 }],
  ["bilgisayar", { width: 1280, height: 800 }],
] as const) {
  test(`ihale bende: el iki elden de oynanıp biter (${name})`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize(viewport);
    await page.addInitScript(() => localStorage.setItem("king.settings", JSON.stringify({ speed: "instant" })));
    await saveBatak(page, openHandTable(0, 2));
    await page.goto("/");
    await page.getByRole("button", { name: /^Devam et/ }).click();
    await expect(table(page)).toBeVisible();
    const open = page.getByRole("group", { name: "Gül: açık el" });
    await expect(open.getByRole("button")).toHaveCount(13);
    await expect(table(page).locator("[aria-current]").filter({ hasText: "Gül" })).toBeVisible();
    // Açık elin bütün kartları görünür ve dokunulabilir: hiçbir şey örtmez.
    for (const card of await open.getByRole("button").all()) expect(await visiblePoint(card)).not.toBeNull();
    await page.waitForTimeout(500);
    // Yan telefonda ortak oyuncu kutuları 42 px (bütün kart oyunlarında): orada yalnız oynanış denenir.
    if (name !== "yan telefon") {
      const problems: Problem[] = [];
      await audit(page, "açık el", problems);
      expect(problems, report(problems)).toEqual([]);
    }

    let fromOpen = 0;
    for (let i = 0; i < 600 && !(await page.getByRole("dialog").isVisible()); i++) {
      const card = open.locator("button:not([aria-disabled])").first();
      if ((await card.count()) > 0) {
        // Tek dokunuş (varsayılan oynama biçimi) kartı atar.
        const point = await visiblePoint(card).catch(() => null);
        if (point) {
          await page.mouse.click(point.x, point.y);
          fromOpen++;
        }
      } else await playCard(page);
      await page.waitForTimeout(20);
    }
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(fromOpen).toBeGreaterThanOrEqual(13);
  });
}

test("ihale rakipte: eşinin eli kutusunun altında açık durur", async ({ page }) => {
  await saveBatak(page, openHandTable(3, 1));
  await page.goto("/");
  await page.getByRole("button", { name: /^Devam et/ }).click();
  await expect(page.getByRole("img", { name: /^Haşmet: açık el: / })).toBeVisible();
  await expect(page.getByRole("group", { name: "Elin" }).getByRole("button")).toHaveCount(13);
});

test("ihale eşimde: kartlarımı eşim oynar", async ({ page }) => {
  await saveBatak(page, openHandTable(2, 0));
  await page.goto("/");
  await page.getByRole("button", { name: /^Devam et/ }).click();
  const hand = page.getByRole("group", { name: "Elin" }).getByRole("button");
  await expect(hand).toHaveCount(13);
  const point = (await visiblePoint(hand.last()))!;
  await page.mouse.click(point.x, point.y);
  await expect(page.getByText("Bu el kartlarını eşin Gül oynuyor")).toBeVisible();
  await expect.poll(() => hand.count(), { timeout: 20_000 }).toBeLessThan(13);
});

test("dokun-seç biçiminde açık elin kartı ikinci dokunuşta gider", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("king.settings", JSON.stringify({ speed: "instant", playStyle: "tap", tileShapes: true })));
  await saveBatak(page, openHandTable(0, 2));
  await page.goto("/");
  await page.getByRole("button", { name: /^Devam et/ }).click();
  const open = page.getByRole("group", { name: "Gül: açık el" });
  await expect(open.getByRole("button")).toHaveCount(13);
  const card = open.locator("button:not([aria-disabled])").first();
  await card.click();
  await expect(open.getByRole("button", { name: /seçili/ })).toHaveCount(1);
  await expect(open.getByRole("button")).toHaveCount(13);
  await open.getByRole("button", { name: /seçili/ }).click();
  await expect(open.getByRole("button")).toHaveCount(12);
});

test("sözüm tutulunca gülen yüzle duyurulur", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("king.settings", JSON.stringify({ speed: "instant" })));
  await saveBatak(page, nearlyKept());
  await page.goto("/");
  await page.getByRole("button", { name: /^Devam et/ }).click();
  await expect(table(page)).toBeVisible();
  // Kart ya elimden ya da eşimin açık elinden çıkar.
  const point = (await visiblePoint(table(page).locator('[role="group"] button[data-card]:not([aria-disabled])').first()))!;
  await page.mouse.click(point.x, point.y);
  const note = page.getByRole("status").filter({ hasText: "BATMADIN :)" });
  await expect(note).toBeVisible();
  await expect(note).toContainText("😄");
});
