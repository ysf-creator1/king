import { expect, test } from "@playwright/test";
import { openKing, reload } from "./helpers";

test("Hesap tut: el girilir, yenilenince kalır, görsel paylaş menüsüne PNG olarak gider", async ({ page }) => {
  // Paylaş menüsü (Web Share API) taklidi: gönderilen dosyayı kaydeder.
  await page.addInitScript(() => {
    const w = window as unknown as { sharedFiles: { name: string; type: string; size: number }[] };
    w.sharedFiles = [];
    Object.defineProperty(navigator, "canShare", { value: (data: { files?: File[] }) => Boolean(data.files?.length) });
    Object.defineProperty(navigator, "share", {
      value: async (data: { files: File[] }) => {
        for (const f of data.files) w.sharedFiles.push({ name: f.name, type: f.type, size: f.size });
      },
    });
  });
  await page.goto("/");
  await openKing(page);
  await page.getByRole("button", { name: "Hesap tut" }).click();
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
  await reload(page);
  await openKing(page);
  await page.getByRole("button", { name: "Hesap tut" }).click();
  await page.getByRole("button", { name: "Cuma King gecesi hesabını aç" }).click();
  await expect(page.getByRole("button", { name: /^Burak −200/ })).toBeVisible();

  await page.getByRole("button", { name: "Sonucu paylaş" }).click();
  const preview = page.getByRole("img", { name: "Paylaşım görseli önizlemesi" });
  await expect(preview).toBeVisible();
  const size = await preview.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]);
  expect(size).toEqual([1080, 1350]);

  await page.getByRole("radio", { name: "Krem" }).click();
  await page.getByRole("button", { name: "Paylaş", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { sharedFiles: { name: string; type: string; size: number }[] }).sharedFiles))
    .toEqual([{ name: expect.stringMatching(/^king-cuma-king-gecesi-\d{4}-\d{2}-\d{2}\.png$/), type: "image/png", size: expect.any(Number) }]);
});

test("paylaş menüsü yoksa görsel indirilir", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { value: undefined });
  });
  await page.goto("/");
  await openKing(page);
  await page.getByRole("button", { name: "Hesap tut" }).click();
  await page.getByRole("button", { name: "Yeni hesap" }).click();
  await page.getByRole("button", { name: "Hesaba başla" }).click();
  await page.getByRole("button", { name: "Sonucu paylaş" }).click();
  await expect(page.getByText(/paylaş menüsü açılmıyor/)).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Paylaş", exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/\.png$/);
});
