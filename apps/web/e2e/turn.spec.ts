import { expect, test, type Page } from "@playwright/test";
import { audit, report, type Problem } from "./audit";

/** Tarayıcı benzetiminde ekran dönmez: kilit yerine pencere yan çevrilir (Android Chrome gibi yalnız tam ekranda). */
async function phone(page: Page, turns: boolean) {
  const upright = page.viewportSize()!;
  await page.exposeFunction("turnPhone", (on: boolean) => page.setViewportSize(on ? { width: 852, height: 394 } : upright));
  await page.addInitScript((works) => {
    localStorage.setItem("king.settings", JSON.stringify({ speed: "instant" }));
    const turn = (on: boolean) => (window as unknown as { turnPhone(on: boolean): Promise<void> }).turnPhone(on);
    // Gerçek tam ekranda Playwright pencereyi çeviremez: tam ekran da benzetilir.
    let full: Element | null = null;
    const setFull = (el: Element | null) => {
      full = el;
      document.dispatchEvent(new Event("fullscreenchange"));
    };
    Object.defineProperty(Document.prototype, "fullscreenElement", { get: () => full });
    Element.prototype.requestFullscreen = async function (this: Element) {
      setFull(this);
    };
    Document.prototype.exitFullscreen = async () => setFull(null);
    Object.assign(ScreenOrientation.prototype, {
      lock: async () => {
        if (!document.fullscreenElement || !works) throw new DOMException("fullscreen", "SecurityError");
        await turn(true);
      },
      unlock: () => void turn(false),
    });
  }, turns);
}
async function open101(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Taş oyunları" }).click();
  await page.getByRole("button", { name: /^101/ }).first().click();
  await page.getByRole("button", { name: /^Oyna/ }).click();
}

test("101: düğme ekranı yan çevirir, geri basınca ve masadan çıkınca dik döner", async ({ page }) => {
  await phone(page, true);
  await open101(page);
  const problems: Problem[] = [];
  await audit(page, "101 dik", problems);
  await page.getByRole("button", { name: "Ekranı yan çevir" }).click();
  const back = page.getByRole("button", { name: "Ekranı dik çevir" });
  await expect(back).toBeVisible();
  await page.screenshot({ path: "test-results/101-yan.png" });
  await back.click();
  await expect(page.getByRole("button", { name: "Ekranı yan çevir" })).toBeVisible();
  await page.getByRole("button", { name: "Ekranı yan çevir" }).click();
  await expect(back).toBeVisible();
  await page.getByRole("button", { name: "Menü", exact: true }).click();
  await page.getByRole("button", { name: /^Ana menüye dön/ }).click();
  await expect.poll(() => page.evaluate(() => [document.fullscreenElement === null, innerHeight > innerWidth])).toEqual([true, true]);
  expect(problems, report(problems)).toEqual([]);
});

test("telefon izin vermezse döndürme ayarı anlatılır", async ({ page }) => {
  await phone(page, false);
  await open101(page);
  await page.getByRole("button", { name: "Ekranı yan çevir" }).click();
  await expect(page.getByRole("dialog")).toContainText("Otomatik döndür");
  await page.screenshot({ path: "test-results/101-yardim.png" });
  expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
});
