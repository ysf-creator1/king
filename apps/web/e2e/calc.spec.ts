import { expect, test } from "@playwright/test";

test("Hesap tut: el girilir, yenilenince kalır, paylaşım görseli PNG olarak iner", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Hesap tut/ }).click();
  await page.getByRole("button", { name: "Yeni hesap" }).click();
  for (const [i, name] of ["Ali", "Burak", "Ceren", "Deniz"].entries()) {
    await page.getByRole("textbox", { name: `${i + 1}. oyuncu` }).fill(name);
  }
  await page.getByRole("textbox", { name: "Oturum adı" }).fill("Cuma King gecesi");
  await page.getByRole("button", { name: "Hesaba başla" }).click();

  const chips = page.getByRole("radiogroup", { name: "Ne oynandı?" });
  await chips.getByRole("radio", { name: /^Kız/ }).click();
  await page.getByRole("button", { name: "Ali: artır" }).click();
  await page.getByRole("button", { name: "Burak: artır" }).click();
  await page.getByRole("button", { name: "Burak: artır" }).click();
  await expect(page.getByRole("button", { name: "Eli kaydet" })).toBeDisabled();
  await page.getByRole("button", { name: "Deniz: artır" }).click();
  await page.getByRole("button", { name: "Eli kaydet" }).click();
  await expect(page.getByRole("button", { name: "El 1, Kız. Düzenlemek için dokun." })).toBeVisible();

  // Kayıt hemen yenilenen sayfada da durur.
  await page.reload();
  await page.getByRole("button", { name: /Hesap tut/ }).click();
  await page.getByRole("button", { name: "Cuma King gecesi hesabını aç" }).click();
  await expect(page.getByRole("button", { name: /^Burak −200/ })).toBeVisible();

  await page.getByRole("button", { name: "Sonucu paylaş" }).click();
  const preview = page.getByRole("img", { name: "Paylaşım görseli önizlemesi" });
  await expect(preview).toBeVisible();
  const size = await preview.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]);
  expect(size).toEqual([1080, 1350]);

  await page.getByRole("radio", { name: "Krem" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "PNG indir" }).click();
  expect((await download).suggestedFilename()).toMatch(/^king-cuma-king-gecesi-\d{4}-\d{2}-\d{2}\.png$/);
});
