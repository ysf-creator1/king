import { expect, test } from "@playwright/test";
import { expectHome, openKing, reload } from "./helpers";

/** Telefonun geri tuşu (tarayıcıda geri) ve yeni sürümün kendiliğinden yüklenmesi. */

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("king.settings", JSON.stringify({ speed: "normal" }));
  });
});

test("üç dokunuşta oyun; geri tuşu paneli kapatır, önceki ekrana döner, ana ekranda uygulamadan çıkar", async ({ page }) => {
  await page.goto("about:blank");
  await page.goto("/");
  await openKing(page);
  await page.getByRole("button", { name: "Masa ayarları" }).click();
  await page.getByRole("button", { name: /Masa kuralları/ }).click();
  await expect(page.getByRole("heading", { name: "Masa kuralları" })).toBeVisible();

  await page.goBack();
  await expect(page.getByRole("heading", { name: "Masa ayarları" })).toBeVisible();
  // Uygulamanın kendi geri düğmesiyle karışık kullanım: geçmiş kaymaz.
  await page.getByRole("button", { name: "Geri" }).click();
  await expect(page.getByRole("heading", { name: "King" })).toBeVisible();

  await page.getByRole("button", { name: /^Oyna/ }).click();
  await expect(page.getByRole("group", { name: "Elin" })).toBeVisible();
  await page.getByRole("button", { name: "Menü" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.waitForTimeout(200);
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Elin" })).toBeVisible();

  // Masadan geri: ana ekran, oyun kayıtlı.
  await page.goBack();
  await expectHome(page);
  await expect(page.getByRole("button", { name: /Devam et/ })).toBeVisible();

  // Yenilenen sayfa ana ekranda açılır; ana ekranda geri tuşu uygulamadan çıkar.
  await openKing(page);
  await page.waitForTimeout(100);
  await reload(page);
  await expectHome(page);
  await page.waitForTimeout(300);
  await page.goBack();
  expect(page.url()).toBe("about:blank");
});

test("yeni sürüm ana ekranda kendiliğinden yüklenir, oyun sırasında yüklenmez", async ({ page, context }) => {
  // Sunucudaki service worker'ın içeriği değişince tarayıcı yeni sürüm sayar.
  let version = 1;
  await context.route("**/sw.js", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `${await response.text()}\n// sürüm ${version}` });
  });
  let loads = 0;
  page.on("load", () => loads++);
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true }));
    }
  });
  await page.waitForTimeout(300);
  expect(loads).toBe(1); // ilk kurulum sayfayı yenilemez

  const publish = () =>
    page.evaluate(async () => {
      const changed = new Promise<void>((resolve) => navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true }));
      await (await navigator.serviceWorker.ready).update();
      await changed;
    });

  await openKing(page);
  await page.getByRole("button", { name: /^Oyna/ }).click();
  await expect(page.getByRole("group", { name: "Elin" })).toBeVisible();
  version = 2;
  await publish();
  await page.waitForTimeout(500);
  expect(loads).toBe(1);
  await expect(page.getByRole("group", { name: "Elin" })).toBeVisible();

  // Ana ekrana dönünce yenilenir ve oyun kaybolmaz.
  await page.getByRole("button", { name: "Menü" }).click();
  await page.getByRole("button", { name: /Ana menüye dön/ }).click();
  await expect.poll(() => loads).toBe(2);
  await expect(page.getByRole("button", { name: /Devam et/ })).toBeVisible();
});
