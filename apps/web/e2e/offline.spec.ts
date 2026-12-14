import { expect, test } from "@playwright/test";

test("ilk ziyaretten sonra internetsiz açılır ve dışarıya istek atmaz", async ({ page, context, baseURL }) => {
  const foreign: string[] = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (url.origin !== new URL(baseURL!).origin && !url.protocol.startsWith("data")) foreign.push(req.url());
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "King" })).toBeVisible();

  // Service worker kurulup sayfayı denetleyene kadar bekle.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true }),
      );
    }
  });

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "King" })).toBeVisible();
  await expect(page.getByText("Bilgisayara karşı oyna")).toBeVisible();

  // Gömülü font gerçekten yüklendi mi?
  const fontLoaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check('800 56px "Fraunces"') && document.fonts.check('16px "Inter"');
  });
  expect(fontLoaded).toBe(true);

  expect(foreign).toEqual([]);
});
