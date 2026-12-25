import { expect, test } from "@playwright/test";

/** Samsung Internet'in koyu modu gibi: tarayıcı açık renkleri kendisi koyulaştırır. */
test.use({ launchOptions: { args: ["--blink-settings=forceDarkModeEnabled=true"] } });

test("tarayıcının zorla koyu modu renkleri çevirmez (beyaz kart beyaz kalır)", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Oyunhane" })).toBeVisible();
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute("content", "dark");
  // Hesaplanan stil çevrilmiş rengi göstermez: ekrana gerçekten çizilen renge bakılır.
  await page.evaluate(() => {
    const card = document.createElement("div");
    card.style.cssText = "position:fixed;left:0;top:0;width:40px;height:40px;background:#fff;z-index:99999";
    document.body.append(card);
  });
  const shot = (await page.screenshot({ clip: { x: 10, y: 10, width: 10, height: 10 } })).toString("base64");
  const pixel = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    return [...context.getImageData(5, 5, 1, 1).data];
  }, shot);
  expect(pixel).toEqual([255, 255, 255, 255]);
});
