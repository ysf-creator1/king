import { expect, type Page } from "@playwright/test";

/**
 * İnsanın sırası gelince bir karar verir. El sonu özeti görünürse true.
 * `beforeCard`: kart oynanmadan hemen önce çağrılır (örneğin koç önerisini beklemek için).
 */
export async function humanStep(page: Page, beforeCard?: () => Promise<void>): Promise<boolean> {
  const next = page.getByRole("button", { name: "Sonraki el" });
  const keep = page.getByRole("button", { name: "Böyle oyna" });
  const select = page.getByRole("heading", { name: "Kontratını seç" });
  const playable = page.locator('[data-playable="true"]');
  await expect(next.or(keep).or(select).or(playable.first())).toBeVisible({ timeout: 10_000 });
  if (await next.isVisible()) return true;
  try {
    if (await keep.isVisible()) {
      await keep.click({ timeout: 1000 });
    } else if (await select.isVisible()) {
      const option = page.locator('[role="radiogroup"] [role="radio"]:not([disabled])').first();
      if (await option.isVisible()) await option.click({ timeout: 1000 });
      await page.getByRole("button", { name: /oyna$/ }).click({ timeout: 1000 });
    } else {
      await beforeCard?.();
      await playable.first().click({ timeout: 1000 });
    }
  } catch {
    // Durum tam o anda değişti (bot oynadı): bir sonraki turda yeniden bakılır.
  }
  return false;
}

/** Ana ekrandan King'in sayfasına: Kart oyunları → King. */
export async function openKing(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Kart oyunları" }).click();
  await page.getByRole("button", { name: /^King/ }).click();
  await expect(page.getByRole("heading", { name: "King" })).toBeVisible();
}

/**
 * Telefonun geri tuşu. Uygulama yeni ekranın geçmiş kaydını ekran çizildikten sonraki görevde yazar
 * (nav/history.ts). Ekran görünür görünmez basılan geri tuşunda tarayıcı, henüz yazılmamış kayda göre
 * hedef seçer ve iki adım geri gider. Bu yüzden önce bekleyen eşitlemenin bitmesi beklenir.
 */
export async function pressBack(page: Page): Promise<void> {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0))));
  await page.goBack();
}

/** Ana ekran göründü mü. */
export async function expectHome(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { name: "Oyunhane" })).toBeVisible();
}

/**
 * Sayfayı yeniler. Uygulama açılışta geçmişi düzeltirken (geri gidiş) gelen yenileme tarayıcıda
 * iptal edilebilir (`net::ERR_ABORTED`); bu durumda kısa bekleyip yeniden dener.
 */
export async function reload(page: Page): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await page.reload();
      // Uygulama açılışta önceki kayıtları geri alır (nav/history.ts); bitmeden basılan geri tuşu
      // o geri gidişle üst üste binip uygulamadan çıkabilir.
      await expect.poll(() => page.evaluate(() => (history.state as { depth?: number } | null)?.depth ?? 0)).toBe(0);
      return;
    } catch (error) {
      if (attempt >= 2 || !String(error).includes("ERR_ABORTED")) throw error;
      await page.waitForTimeout(400);
    }
  }
}
