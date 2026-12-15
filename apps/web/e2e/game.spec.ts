import { expect, test } from "@playwright/test";
import { humanStep } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("king.settings", JSON.stringify({ speed: "instant", oneTapPlay: true }));
  });
});

test("bir el oynanır; sayfa yenilenince oyun kaldığı yerden sürer", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Bilgisayara karşı oyna/ }).click();
  await expect(page.getByRole("heading", { name: "Yeni oyun" })).toBeVisible();
  await page.getByRole("button", { name: "Oyunu başlat" }).click();
  await expect(page.getByRole("group", { name: "Elin" })).toBeVisible();

  let done = false;
  for (let i = 0; i < 80 && !done; i++) done = await humanStep(page);
  expect(done).toBe(true);
  await expect(page.getByRole("heading", { name: "El 1 bitti" })).toBeVisible();
  await page.getByRole("button", { name: "Sonraki el" }).click();
  await expect(page.getByText("El 2/20 · 1. tur")).toBeVisible();

  // Kayıt her hamlede eşzamanlı yazılır: hemen yenilense de son hamle kaybolmaz.
  await page.reload();
  const resume = page.getByRole("button", { name: /Kaldığın yerden devam et/ });
  await expect(resume).toBeVisible();
  await expect(resume).toContainText("El 2/20");
  await resume.click();
  await expect(page.getByText("El 2/20 · 1. tur")).toBeVisible();
  await expect(page.getByRole("group", { name: "Elin" })).toBeVisible();

  // Oyunu bırakınca kayıt silinir.
  await page.getByRole("button", { name: "Menü" }).click();
  await page.getByRole("button", { name: "Oyunu bırak" }).click();
  await page.getByRole("button", { name: "Evet, oyunu bırak" }).click();
  await expect(page.getByRole("heading", { name: "King" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "King" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Kaldığın yerden devam et/ })).toHaveCount(0);
});

test("rakipler ayrı seviyelerde; Ekstra zor botlar Web Worker'da düşünür ve bir el oynanır", async ({ page }) => {
  test.setTimeout(90_000);
  const workers: string[] = [];
  page.on("worker", (w) => workers.push(w.url()));
  await page.goto("/");
  await page.getByRole("button", { name: /Bilgisayara karşı oyna/ }).click();
  await page.getByRole("radio", { name: /Ekstra zor/ }).click();
  await page.getByRole("button", { name: "Rakipleri ayrı ayrı ayarla" }).click();
  await page.getByRole("radiogroup", { name: "Mert (karşıda) seviyesi" }).getByRole("radio", { name: "Orta" }).click();
  await expect(page.getByRole("radiogroup", { name: "Ayşe (sağda) seviyesi" }).getByRole("radio", { name: "Ekstra zor" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page.getByRole("button", { name: "Oyunu başlat" }).click();
  await expect(page.getByRole("group", { name: "Elin" })).toBeVisible();

  let done = false;
  for (let i = 0; i < 120 && !done; i++) done = await humanStep(page);
  expect(done).toBe(true);
  await expect(page.getByRole("heading", { name: "El 1 bitti" })).toBeVisible();
  expect(workers.some((url) => url.includes("bot.worker"))).toBe(true);
});
