import { expect, test, type Page } from "@playwright/test";
import { KASTET_FILLING, saveTable } from "./finishing";
import { CHAIN, CHAIN_RACK, LIMIT, OKEY_LEFT, OKEY_MINE, TIGHT } from "./yuzbir";

/** 101 ve Kastet: oyuncu notlarından (31.12.2026 – 1.1.2027) çıkan sınamalar. */
async function open(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: /Devam et/ }).first().click();
  await expect(page.getByRole("button", { name: "Seri diz" })).toBeVisible();
}

test("101: okeyle yan yana duran taş yere işliyorsa İşle çıkar; Geri al taşları yerine koyar; kalan taşla el biter", async ({ page }) => {
  await saveTable(page, CHAIN);
  await page.addInitScript((rack) => localStorage.setItem("king.rack", rack), JSON.stringify(CHAIN_RACK));
  await open(page);
  const rack = page.getByRole("group", { name: "Istakan" }).getByRole("button");
  await expect(rack).toHaveCount(3);
  const places = () => rack.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)));
  const before = await places();
  await page.getByRole("button", { name: "İşle", exact: true }).click();
  await expect(rack).toHaveCount(1);
  // Siyah 8-9-10'a değil, sarı seriye: 7-8-9-okey-11.
  await expect(page.getByRole("list", { name: "Açılan perler" }).getByRole("listitem").nth(1).locator("[data-fly]")).toHaveCount(5);
  await page.getByRole("button", { name: "Geri al" }).click();
  await expect(rack).toHaveCount(2);
  await page.getByRole("button", { name: "Geri al" }).click();
  await expect(rack).toHaveCount(3);
  await expect.poll(places).toEqual(before);
  await expect(page.getByRole("button", { name: "Geri al" })).toHaveCount(0);
  await page.getByRole("button", { name: "İşle", exact: true }).click();
  await page.getByRole("button", { name: "Eli bitir" }).click();
  await expect(page.getByRole("button", { name: "Sonraki el" })).toBeVisible();
});

test("101: bir turda iki uca toplam 3 taş; kalan taş için neden söylenir, atmak cezasız", async ({ page }) => {
  await saveTable(page, LIMIT);
  await open(page);
  await page.getByRole("button", { name: "Hepsini işle" }).click();
  await expect(page.getByRole("list", { name: "Açılan perler" }).locator("[data-fly]")).toHaveCount(6);
  // Durum satırı (varsayılan ayarda gizli) ve görünen bildirim.
  await expect(page.getByText("Bir turda bir uca en çok 2, bir pere toplam 3 taş işlenir")).toHaveCount(2);
  await page.waitForTimeout(400);
  await expect(page.getByRole("button", { name: "İşle", exact: true })).toHaveCount(0);
  await page.screenshot({ path: "vitrin-sonuc/not7/101-sinir.png" });
  // Tek dokunuş atar: uyarı çıkmaz.
  await page.getByRole("button", { name: /^Sarı 9/ }).click();
  await expect(page.getByRole("group", { name: "Istakan" }).getByRole("button")).toHaveCount(1);
  await expect(page.getByText(/100 ceza|cezası 100/)).toHaveCount(0);
});

test("101: yerdeki taşlar aynıyken dizme düğmeleri per ve çift alanını oynatmaz", async ({ page }) => {
  await saveTable(page, TIGHT);
  await page.setViewportSize({ width: 402, height: 740 });
  await open(page);
  const layout = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-fit]")].map((el) => `${el.clientWidth} ${el.style.getPropertyValue("--cols")} ${el.style.getPropertyValue("--fit")}`).join(" / "));
  for (const height of [710, 740, 760]) {
    await page.setViewportSize({ width: 402, height });
    await page.waitForTimeout(150);
    const first = await layout();
    for (const name of ["Çift diz", "Seri diz", "Çift diz", "Seri diz"]) {
      await page.getByRole("button", { name }).click();
      expect(await layout()).toBe(first);
    }
  }
});

test("Kastet: yere yeni per inince taşlar yeniden sığar, son sıra kesilmez", async ({ page }) => {
  await saveTable(page, KASTET_FILLING);
  await page.setViewportSize({ width: 402, height: 760 });
  await page.goto("/");
  await page.getByRole("button", { name: /Devam et/ }).first().click();
  const list = page.locator("[data-fit]");
  const melds = list.locator("> li");
  await expect(melds).not.toHaveCount(0);
  const before = await melds.count();
  await page.getByRole("button", { name: "İpucu" }).click();
  await expect.poll(() => melds.count()).toBeGreaterThan(before);
  // Yerleşim otursun: kısa süre taşıp düzelen de sayılmasın, taşıp kalan da kaçmasın.
  await page.waitForTimeout(500);
  expect(await list.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(0);
});

for (const [who, table, lines] of [
  ["rakiplerde", OKEY_LEFT, [/ elinde okeyle kaldı: \+100$/, / elinde okeyle kaldı: \+200$/]],
  ["bende", OKEY_MINE, [/^Elinde okey kaldı: \+100$/]],
] as const) {
  test(`101: elde kalan okey el sonunda ayrı satırda yazar (${who}); küçük telefonda da sığar`, async ({ page }, info) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await saveTable(page, table);
    await open(page);
    await page.getByRole("group", { name: "Istakan" }).getByRole("button").first().click();
    const next = page.getByRole("button", { name: "Sonraki el" });
    await expect(next).toBeVisible();
    const notes = page.getByRole("dialog").getByRole("listitem");
    for (const line of lines) await expect(notes.filter({ hasText: line })).toHaveCount(1);
    await expect(notes.filter({ hasText: /okey/i })).toHaveCount(lines.length);
    await expect(next).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath("el-sonu.png") });
  });
}
