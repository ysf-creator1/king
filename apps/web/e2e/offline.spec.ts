import { expect, test, type Page } from "@playwright/test";
import { expectHome, humanStep, openKing, reload } from "./helpers";

/** Service worker kurulup sayfayı denetleyene kadar bekler (ilk ziyaret). */
async function waitForServiceWorker(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true }),
      );
    }
  });
}

test("ilk ziyaretten sonra internetsiz açılır ve dışarıya istek atmaz", async ({ page, context, baseURL }) => {
  const foreign: string[] = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (url.origin !== new URL(baseURL!).origin && !url.protocol.startsWith("data")) foreign.push(req.url());
  });

  await page.goto("/");
  await expectHome(page);
  await waitForServiceWorker(page);

  await context.setOffline(true);
  await reload(page);
  await expectHome(page);
  await openKing(page);
  await expect(page.getByRole("button", { name: /^Oyna/ })).toBeVisible();

  // Gömülü font gerçekten yüklendi mi?
  const fontLoaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return document.fonts.check('800 56px "Fraunces"') && document.fonts.check('16px "Inter"');
  });
  expect(fontLoaded).toBe(true);

  expect(foreign).toEqual([]);
});

/**
 * SPEC §8: "Uçak modunda bütün çevrimdışı özellikler çalışır." İnternet kesikken her bölüm denenir.
 * Worker dosyası yüklenemezse oyun sessizce ana iş parçacığına düşerdi: bu yüzden başarısız istek de aranır.
 */
test("internetsiz: oyun (bot ve koç Worker'ı), hesaplayıcı, dersler, bulmaca, ayarlar, istatistik", async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    // Yalnız ilk açılışta: yenileyince ayar ekranında yapılan değişiklik kalmalı.
    if (sessionStorage.getItem("seeded") !== null) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("king.settings", JSON.stringify({ speed: "instant", oneTapPlay: true }));
    // Destekler varsayılan kapalı; koç Worker'ını denemek için Başlangıç seviyesi açılır.
    localStorage.setItem("king.training", JSON.stringify({ supports: { suggestion: true, dimIllegal: true, tracker: true, voids: true, penaltyCounter: true }, timing: "immediate" }));
  });
  const failed: string[] = [];
  const workers: string[] = [];
  const sockets: string[] = [];
  page.on("requestfailed", (req) => failed.push(`${req.url()} (${req.failure()?.errorText})`));
  // İnternetsizken hiçbir WebSocket açılmaz: ne lobi (çevrimiçi sayısı) ne oyun odası.
  page.on("websocket", (ws) => sockets.push(ws.url()));
  page.on("worker", (w) => workers.push(w.url()));

  await page.goto("/");
  await waitForServiceWorker(page);
  await context.setOffline(true);
  // İnternet varken lobi bağlanmış olabilir; bundan sonrası sayılır.
  sockets.length = 0;
  await reload(page);
  await expectHome(page);
  await expect(page.getByRole("button", { name: /çevrimiçi/ })).toHaveCount(0);

  // Bilgisayara karşı oyna, eğitici mod Başlangıç seviyesinde (koç önerisi hemen).
  await openKing(page);
  await page.getByRole("button", { name: "Masa ayarları" }).click();
  await page.getByRole("radio", { name: /Ekstra zor/ }).click();
  await page.getByRole("button", { name: "Oyunu başlat" }).click();
  await expect(page.getByRole("group", { name: "Elin" })).toBeVisible();
  let coachSeen = false;
  let done = false;
  // İlk kart sırasında koçun önerisi (Worker'dan) gelene kadar bekle.
  const waitForCoach = async () => {
    if (coachSeen) return;
    await expect(page.getByTestId("coach-balloon")).toBeVisible({ timeout: 15_000 });
    coachSeen = true;
  };
  for (let i = 0; i < 120 && !done; i++) done = await humanStep(page, waitForCoach);
  expect(done).toBe(true);
  await expect(page.getByRole("heading", { name: "El 1 bitti" })).toBeVisible();
  expect(coachSeen).toBe(true);
  expect(workers.some((url) => url.includes("bot.worker"))).toBe(true);
  expect(workers.some((url) => url.includes("coach.worker"))).toBe(true);
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Devam et/ })).toBeVisible();

  // Hesaplayıcı: el kaydedilir, yenileyince geri gelir (IndexedDB).
  await openKing(page);
  await page.getByRole("button", { name: "Hesap tut" }).click();
  await page.getByRole("button", { name: "Yeni hesap" }).click();
  for (const [i, name] of ["Ali", "Burak", "Ceren", "Deniz"].entries()) {
    await page.getByRole("textbox", { name: `${i + 1}. oyuncu` }).fill(name);
  }
  await page.getByRole("textbox", { name: "Oturum adı" }).fill("Uçakta King");
  await page.getByRole("button", { name: "Hesaba başla" }).click();
  await page.getByRole("radiogroup", { name: "Ne oynandı?" }).getByRole("radio", { name: /^Rıfkı/ }).click();
  await page.getByRole("button", { name: "Ali: artır" }).click();
  await page.getByRole("button", { name: "Eli kaydet" }).click();
  await expect(page.getByRole("button", { name: "El 1, Rıfkı. Düzenlemek için dokun." })).toBeVisible();
  await reload(page);
  await openKing(page);
  await page.getByRole("button", { name: "Hesap tut" }).click();
  await page.getByRole("button", { name: "Uçakta King hesabını aç" }).click();
  await expect(page.getByRole("button", { name: "El 1, Rıfkı. Düzenlemek için dokun." })).toBeVisible();
  await page.goto("/");

  // Kural turu: ders ve bulmaca.
  await openKing(page);
  await page.getByRole("button", { name: "Kurallar" }).click();
  await page.getByRole("button", { name: /Kupa Almaz/ }).first().click();
  await expect(page.getByRole("heading", { name: /Kupa Almaz/ })).toBeVisible();
  await page.getByRole("button", { name: "Geri" }).click();
  await page.getByRole("button", { name: /Bulmacalar/ }).click();
  await page.getByRole("button", { name: /Altında kal/ }).click();
  await expect(page.getByRole("heading", { name: /Altında kal/ })).toBeVisible();
  await page.goto("/");

  // Ayarlar: deste (kart oyununun ayarı, masadaki menüden) değişir ve yenileyince kalır.
  // (King'in masasında el özeti açık kaldığı için Pişti masası kullanılır.)
  const openTableSettings = async () => {
    await page.getByRole("button", { name: "Kart oyunları" }).click();
    await page.getByRole("button", { name: /^Pişti/ }).click();
    await page.getByRole("button", { name: /^(Oyna|Devam)/ }).first().click();
    await page.getByRole("button", { name: "Menü" }).click();
    await page.getByRole("button", { name: /Ayarlar/ }).click();
  };
  await openTableSettings();
  await page.getByRole("button", { name: /Kart desenleri/ }).click();
  await page.getByRole("radio", { name: /Çini/ }).click();
  await page.getByRole("button", { name: "Desteyi uygula" }).click();
  // Ekran kapanınca tarayıcı geçmişi düzeltilir; bitmeden yenilemek yüklemeyi iptal eder (CI'da oldu).
  await expect(page.getByRole("button", { name: /Kart desenleri/ })).toBeVisible();
  await page.waitForTimeout(300);
  await reload(page);
  await openTableSettings();
  await page.getByRole("button", { name: /Kart desenleri/ }).click();
  await expect(page.getByRole("radio", { name: /Çini/ })).toHaveAttribute("aria-checked", "true");
  await page.goto("/");

  // İstatistik ekranı açılır.
  await openKing(page);
  await page.getByRole("button", { name: "İstatistik" }).click();
  await expect(page.getByRole("heading", { name: "İstatistik" })).toBeVisible();

  expect(failed).toEqual([]);
  expect(sockets).toEqual([]);
});
