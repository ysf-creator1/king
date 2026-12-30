import { audit, report, type Problem } from "./audit";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { expectHome, openKing, reload } from "./helpers";
import { openGame } from "./tableGames";

/**
 * Çevrimiçi oyun (M7): iki tarayıcı aynı odada, boş koltuklarda yapay zekâ. Oyun sunucusu
 * playwright.config.ts'te başlatılır (apps/server, hızlı zamanlama).
 */

async function player(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ baseURL: "http://localhost:4173" });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem("king.settings", JSON.stringify({ speed: "instant", oneTapPlay: true }));
  });
  return page;
}

/** Bekleyen karar bu oyuncudaysa verir; beklemeden döner. El özeti görünürse "summary". */
async function step(page: Page): Promise<"summary" | "acted" | "idle"> {
  if (await page.getByRole("heading", { name: /El \d+ bitti/ }).isVisible()) return "summary";
  try {
    const keep = page.getByRole("button", { name: "Böyle oyna" });
    if (await keep.isVisible()) {
      await keep.click({ timeout: 1000 });
      return "acted";
    }
    if (await page.getByRole("heading", { name: "Kontratını seç" }).isVisible()) {
      const option = page.locator('[role="radiogroup"] [role="radio"]:not([disabled])').first();
      if (await option.isVisible()) await option.click({ timeout: 1000 });
      await page.getByRole("button", { name: /oyna$/ }).click({ timeout: 1000 });
      return "acted";
    }
    const playable = page.locator('[data-playable="true"]').first();
    if (await playable.isVisible()) {
      await playable.click({ timeout: 1000 });
      return "acted";
    }
  } catch {
    // Durum tam o anda değişti: bir sonraki turda yeniden bakılır.
  }
  return "idle";
}

/** İki oyuncu da el özetini görene dek oynar. `midway` belli sayıda hamleden sonra bir kez çağrılır. */
async function playHand(pages: Page[], midway?: { after: number; run: () => Promise<void> }): Promise<void> {
  let acted = 0;
  let ran = false;
  for (let i = 0; i < 600; i++) {
    const results = [];
    for (const page of pages) results.push(await step(page));
    acted += results.filter((r) => r === "acted").length;
    if (midway && !ran && acted >= midway.after) {
      ran = true;
      await midway.run();
    }
    if (results.every((r) => r === "summary")) return;
    if (results.every((r) => r !== "acted")) await pages[0]!.waitForTimeout(100);
  }
  throw new Error("El bitmedi");
}

test("iki cihaz aynı odada oynar; sayfasını yenileyen oyuncu koltuğuna döner", async ({ browser }) => {
  test.setTimeout(150_000);
  const host = await player(browser);
  const guest = await player(browser);

  // Kurucu odayı kurar.
  await host.goto("/");
  await openKing(host);
  await host.getByRole("button", { name: "Arkadaşlarla oyna" }).click();
  await host.getByLabel("Takma adın").fill("Ayla");
  await host.getByRole("radio", { name: "Kolay" }).click();
  await host.getByRole("button", { name: "Oda kur" }).click();
  const title = host.getByRole("heading", { name: /^Oda \d{3} \d{3}$/ });
  await expect(title).toBeVisible();
  const code = (await title.textContent())!.replace(/\D/g, "");

  // Arkadaşı davet bağlantısıyla gelir: kod yazılı.
  await guest.goto(`/?oda=${code}`);
  await expect(guest.getByRole("heading", { name: "Arkadaşlarla oyna" })).toBeVisible();
  await expect(guest.locator("input[inputmode=numeric]")).toHaveValue(code);
  await guest.getByLabel("Takma adın").fill("Barış");
  await guest.getByRole("button", { name: "Katıl" }).click();
  await expect(guest.getByText("Kurucunun oyunu başlatması bekleniyor…")).toBeVisible();
  await expect(host.getByTestId("lobby-seats")).toContainText("Barış");

  await host.getByRole("button", { name: /Oyunu başlat/ }).click();
  for (const page of [host, guest]) await expect(page.getByRole("group", { name: "Elin" })).toBeVisible();
  // Herkes kendini altta görür; rakip plakalarında öbürünün adı.
  await expect(host.locator("[data-seat]").filter({ hasText: "Barış" })).toBeVisible();
  await expect(guest.locator("[data-seat]").filter({ hasText: "Ayla" })).toBeVisible();

  // Sesli sohbet: masada başka insan varken mikrofon düğmesi var, varsayılanda kapalı; açılınca
  // mikrofon izni yoksa (test tarayıcısı) yalnız dinler.
  const mic = host.getByTestId("voice-button");
  await expect(mic).toHaveAttribute("data-mode", "off");
  await expect(guest.getByTestId("voice-button")).toBeVisible();
  await mic.click();
  await host.getByRole("button", { name: "Sesli sohbeti aç" }).click();
  await expect(mic).not.toHaveAttribute("data-mode", "off");
  // İzin yoksa panel ne yapılacağını yazar ve açık kalır; oyuncu kapatır.
  await expect(host.getByTestId("voice-perm")).toBeVisible();
  await host.getByRole("button", { name: "Kapat" }).last().click();

  // Tepkiler: misafirin seçtiği laf kurucunun masasında misafirin plakasından çıkar.
  await guest.getByRole("button", { name: "Laf gönder" }).click();
  const phrase = guest.getByTestId("reaction-panel").locator("[data-reaction^=p-]").first();
  const id = (await phrase.getAttribute("data-reaction"))!;
  await phrase.click();
  await expect(host.locator(`[data-testid=reaction-bubble][data-reaction="${id}"]`)).toBeVisible();

  // El ortasında misafir sayfayı yeniler ve ana menüden odaya döner.
  await playHand([host, guest], {
    after: 6,
    run: async () => {
      await reload(guest);
      await guest.getByRole("button", { name: /Çevrimiçi odaya dön/ }).click();
      await expect(guest.getByRole("group", { name: "Elin" })).toBeVisible();
    },
  });

  // İkisi de "Sonraki el" der; ikinci el başlar.
  await host.getByRole("button", { name: "Sonraki el" }).click();
  await expect(host.getByText(/Diğer oyuncular bekleniyor/)).toBeVisible();
  await guest.getByRole("button", { name: "Sonraki el" }).click();
  for (const page of [host, guest]) await expect(page.getByText(/^El 2\/20/)).toBeVisible();

  // Misafir odadan çıkar: yerine yapay zekâ oynar.
  await guest.getByRole("button", { name: "Menü" }).click();
  await guest.getByRole("button", { name: "Odadan çık" }).click();
  await guest.getByRole("button", { name: "Evet, çık" }).click();
  await expectHome(guest);
  await expect(guest.getByRole("button", { name: /Çevrimiçi odaya dön/ })).toHaveCount(0);
  await expect(host.locator("[data-seat]").filter({ hasText: "Barış" })).toContainText("Yapay zekâ oynuyor");
});

test("yanlış oda koduna anlaşılır hata", async ({ browser }) => {
  const page = await player(browser);
  await page.goto("/");
  await openKing(page);
  await page.getByRole("button", { name: "Arkadaşlarla oyna" }).click();
  await page.getByLabel("Takma adın").fill("Cem");
  await page.locator("input[inputmode=numeric]").fill("000000");
  await page.getByRole("button", { name: "Katıl" }).click();
  await expect(page.getByRole("alert")).toHaveText("Bu kodla açık bir oda yok.");
});

test("çevrimiçi oyuncular: sayı görünür, davet gönderilir, kabul eden aynı odaya girer", async ({ browser }) => {
  const tag = Math.floor(Math.random() * 1e6).toString(36);
  const ali = await player(browser);
  const banu = await player(browser);
  await ali.addInitScript((name) => localStorage.setItem("king.online.name", name), `Ali-${tag}`);
  await banu.addInitScript((name) => localStorage.setItem("king.online.name", name), `Banu-${tag}`);
  await ali.goto("/");
  await banu.goto("/");

  // Ana menüde çevrimiçi sayısı; dokununca liste.
  const chip = ali.getByRole("button", { name: /çevrimiçi: oyuncu listesini aç/ });
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(ali.getByRole("heading", { name: "Çevrimiçi oyuncular" })).toBeVisible();
  await ali.getByRole("button", { name: `Banu-${tag} oyuncusunu davet et` }).click();
  await ali.getByRole("dialog").getByRole("button", { name: "King" }).click();
  await ali.getByRole("button", { name: "Davet gönder" }).click();

  // Ali için oda kendiliğinden kuruldu; Banu'ya teklif geldi.
  await expect(ali.getByRole("heading", { name: /^Oda \d{3} \d{3}$/ })).toBeVisible();
  const offer = banu.getByRole("alertdialog", { name: `Ali-${tag} seni King oynamaya çağırıyor` });
  await expect(offer).toBeVisible();
  await offer.getByRole("button", { name: "Kabul et" }).click();

  await expect(banu.getByRole("heading", { name: /^Oda \d{3} \d{3}$/ })).toBeVisible();
  await expect(ali.getByTestId("lobby-seats")).toContainText(`Banu-${tag}`);
  await ali.context().close();
  await banu.context().close();
});

test("ana ekranın üst satırı bölünmez: ad, çevrimiçi sayısı ve üç simge her telefonda aynı satırda", async ({ browser }) => {
  const page = await player(browser);
  await page.goto("/");
  const chip = page.getByRole("button", { name: /çevrimiçi: oyuncu listesini aç/ });
  await expect(chip).toBeVisible();
  const row = [chip, page.getByRole("button", { name: /^Davetler/ }), page.getByTestId("progress-button"), page.getByRole("button", { name: "Ayarlar", exact: true })];
  const sizes = [320, 360, 375, 390, 393, 402, 440].map((width) => ({ width, text: "normal" }));
  for (const { width, text } of [...sizes, { width: 390, text: "large" }]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate((t) => (document.documentElement.dataset.text = t), text);
    const title = (await page.getByRole("heading", { name: "Oyunhane" }).boundingBox())!;
    const boxes = await Promise.all(row.map(async (button) => (await button.boundingBox())!));
    expect(new Set(boxes.map((b) => Math.round(b.y))).size, `${width} px: düğmeler aynı satırda`).toBe(1);
    expect(boxes[0]!.y, `${width} px: düğmeler adın yanında`).toBeLessThan(title.y + title.height);
    expect(boxes[0]!.x, `${width} px: ad düğmelere binmez`).toBeGreaterThanOrEqual(title.x + title.width);
    expect(boxes[3]!.x + boxes[3]!.width, `${width} px: ekrandan taşmaz`).toBeLessThanOrEqual(width);
  }
  await page.context().close();
});

test("ana ekrandan davet: oyunun ayarları gönderilmeden önce seçilir ve odada yazar, çağır düğmesinde sayı görünür", async ({ browser }) => {
  const tag = Math.floor(Math.random() * 1e6).toString(36);
  const ali = await player(browser);
  const banu = await player(browser);
  await ali.addInitScript((name) => localStorage.setItem("king.online.name", name), `Ali-${tag}`);
  await banu.addInitScript((name) => localStorage.setItem("king.online.name", name), `Banu-${tag}`);
  await ali.goto("/");
  await banu.goto("/");
  await ali.getByRole("button", { name: /çevrimiçi: oyuncu listesini aç/ }).click();
  await ali.getByRole("button", { name: `Banu-${tag} oyuncusunu davet et` }).click();
  // Ayarlar oyuna göre değişir; kapatınca oyun seçimine dönülür.
  await ali.getByRole("dialog").getByRole("button", { name: "Tavla", exact: true }).click();
  await expect(ali.getByRole("dialog").getByText("Maç kaç sayı")).toBeVisible();
  await ali.getByRole("dialog").getByRole("button", { name: "Kapat" }).click();
  await ali.getByRole("dialog").getByRole("button", { name: "Kelime Yarışı" }).click();
  await expect(ali.getByRole("dialog").getByText("Kategoriler")).toBeVisible();
  await ali.getByRole("dialog").getByRole("radio", { name: /^15/ }).click();
  const problems: Problem[] = [];
  await audit(ali, "davet ayarları", problems);
  expect(problems, report(problems)).toEqual([]);
  await expect(banu.getByRole("alertdialog")).toHaveCount(0);
  await ali.getByRole("button", { name: "Davet gönder" }).click();
  await expect(ali.getByRole("heading", { name: /^Oda \d{3} \d{3}$/ })).toBeVisible();
  await expect(ali.getByText(/15 kelime/)).toBeVisible();
  await expect(ali.getByRole("button", { name: /Çevrimiçi oyuncuları çağır \d+ çevrimiçi/ })).toBeVisible();
  await banu.getByRole("alertdialog").getByRole("button", { name: "Kabul et" }).click();
  await expect(banu.getByText(/15 kelime/)).toBeVisible();
  await ali.context().close();
  await banu.context().close();
});

test("meşgul oyuncuya davet: kart açılmaz, masadaki mektup simgesinden kabul edilir, oyun kayıtlı kalır", async ({ browser }) => {
  const tag = Math.floor(Math.random() * 1e6).toString(36);
  const ali = await player(browser);
  const banu = await player(browser);
  await ali.addInitScript((name) => localStorage.setItem("king.online.name", name), `Ali-${tag}`);
  await banu.addInitScript((name) => localStorage.setItem("king.online.name", name), `Banu-${tag}`);
  await ali.goto("/");
  await banu.goto("/");
  await openKing(banu);
  await banu.getByRole("button", { name: /^Oyna/ }).click();
  await expect(banu.getByRole("group", { name: "Elin" })).toBeVisible();
  await expect(banu.getByRole("button", { name: /^Davetler/ })).toHaveCount(0);

  await ali.getByRole("button", { name: /çevrimiçi: oyuncu listesini aç/ }).click();
  await expect(ali.getByRole("listitem").filter({ hasText: `Banu-${tag}` })).toContainText("Meşgul");
  await ali.getByRole("button", { name: `Banu-${tag} oyuncusunu davet et` }).click();
  await ali.getByRole("dialog").getByRole("button", { name: "King" }).click();
  await ali.getByRole("button", { name: "Davet gönder" }).click();
  await expect(ali.getByRole("heading", { name: /^Oda \d{3} \d{3}$/ })).toBeVisible();

  const mail = banu.getByRole("button", { name: "Davetler, 1 yeni" });
  await expect(mail).toBeVisible();
  await expect(banu.getByRole("alertdialog")).toHaveCount(0);
  await mail.click();
  await expect(banu.getByText(/King · \d+ dk kaldı/)).toBeVisible();
  await banu.getByRole("button", { name: `Kabul et: Ali-${tag}` }).click();
  await expect(banu.getByRole("heading", { name: /^Oda \d{3} \d{3}$/ })).toBeVisible();
  await expect(ali.getByTestId("lobby-seats")).toContainText(`Banu-${tag}`);

  // Bilgisayara karşı oyun kaybolmadı.
  await banu.getByRole("button", { name: "Odadan çık" }).click();
  await banu.getByRole("button", { name: "Evet, çık" }).click();
  await expectHome(banu);
  await expect(banu.getByRole("button", { name: /Devam et/ })).toBeVisible();
  await ali.context().close();
  await banu.context().close();
});

test("bilgisayarda iki sekme: bağlantı son açılana geçer, eski sekme dokununca ya da öne gelince geri alır", async ({ browser }) => {
  const first = await player(browser);
  await first.goto("/");
  await expect(first.getByRole("button", { name: /çevrimiçi: oyuncu listesini aç/ })).toBeVisible();
  // Aynı tarayıcıda ikinci sekme: aynı cihaz anahtarı, sunucu eskisini düşürür.
  const second = await first.context().newPage();
  await second.goto("/");
  await expect(second.getByRole("button", { name: /çevrimiçi: oyuncu listesini aç/ })).toBeVisible();
  const elsewhere = first.getByRole("button", { name: /başka bir sekmede/ });
  await expect(elsewhere).toBeVisible();
  await elsewhere.click();
  await expect(first.getByRole("button", { name: /çevrimiçi: oyuncu listesini aç/ })).toBeVisible();
  await expect(second.getByRole("button", { name: /başka bir sekmede/ })).toBeVisible();
  // Sekme öne gelince kendiliğinden geri alır.
  await second.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(second.getByRole("button", { name: /çevrimiçi: oyuncu listesini aç/ })).toBeVisible();
  await first.context().close();
});

test("rövanş: iki tarafta da aynı panel; biri ister, öbürü kabul eder, yeni maç kendiliğinden başlar", async ({ browser }) => {
  const host = await player(browser);
  const guest = await player(browser);
  await host.goto("/");
  await openGame(host, { name: "Satranç", section: "Tahta oyunları" });
  await host.getByRole("button", { name: "Arkadaşlarla oyna" }).click();
  await host.getByLabel("Takma adın").fill("Ayla");
  await host.getByRole("button", { name: "Oda kur" }).click();
  const title = host.getByRole("heading", { name: /^Oda \d{3} \d{3}$/ });
  await expect(title).toBeVisible();
  await guest.goto(`/?oda=${(await title.textContent())!.replace(/\D/g, "")}`);
  await guest.getByLabel("Takma adın").fill("Barış");
  await guest.getByRole("button", { name: "Katıl" }).click();
  await expect(host.getByTestId("lobby-seats")).toContainText("Barış");
  await host.getByRole("button", { name: /Oyunu başlat/ }).click();

  // Sırası gelen pes eder: maç biter.
  for (const page of [host, guest]) await expect(page.getByTestId("module-table")).toBeVisible();
  const [loser, winner, name] = (await host.getByRole("button", { name: "Pes et" }).isEnabled()) ? [host, guest, "Ayla"] : [guest, host, "Barış"];
  await loser.getByRole("button", { name: "Pes et" }).click();
  await loser.getByRole("button", { name: "Pes ediyorum, eminim" }).click();

  // Güç puanı: iki yeni oyuncu 1000'den başlar; kazanan aldığını, kaybeden verdiğini görür.
  await expect(winner.getByTestId("rating-result")).toHaveText(/Güç puanın10\d\d\+\d+/);
  await expect(loser.getByTestId("rating-result")).toHaveText(/Güç puanın9\d\d[−-]\d+/);
  if (process.env.SHOTS) for (const [n, page] of [["kazanan", winner], ["kaybeden", loser]] as const) await page.screenshot({ path: `vitrin-sonuc/puan/son-${n}.png` });

  // Kazanan da aynı paneli görür; kaybeden ister, kazanana net bir soru çıkar.
  await expect(winner.getByTestId("rematch").getByRole("button", { name: "Tekrar oyna" })).toBeVisible();
  await loser.getByRole("button", { name: "Rövanş iste" }).click();
  await expect(loser.getByTestId("rematch")).toContainText("İsteğin gitti");
  await expect(winner.getByTestId("rematch")).toContainText(`${name} rövanş istiyor!`);
  await winner.getByRole("button", { name: "Kabul et" }).click();
  for (const page of [host, guest]) await expect(page.getByTestId("rematch-starting")).toContainText("2. maç");
  for (const page of [host, guest]) {
    await expect(page.getByTestId("rematch-starting")).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }

  // Rakibin unvanı plakasında; dokununca o oyundaki puanı yazar.
  await winner.locator("[data-rated]").first().click();
  await expect(winner.getByRole("dialog")).toContainText(/9\d\d/);
  await winner.keyboard.press("Escape");
  await expect(winner.getByRole("dialog")).toHaveCount(0);

  // İkinci maçtan sonra biri kalkarsa öbürüne söylenir.
  const second = (await host.getByRole("button", { name: "Pes et" }).isEnabled()) ? host : guest;
  await second.getByRole("button", { name: "Pes et" }).click();
  await second.getByRole("button", { name: "Pes ediyorum, eminim" }).click();
  await guest.getByRole("button", { name: "Masadan kalk" }).click();
  await expect(host.getByTestId("rematch")).toContainText("Barış masadan kalktı");
  await expect(host.getByRole("button", { name: "Yapay zekâyla oyna" })).toBeVisible();
  await host.context().close();
  await guest.context().close();
});

test("Kelime Yarışı odası: boş koltuk görünmez, gelen eklenir; kelime sayısı, kategori ve seviye oda kurarken seçilir", async ({ browser }) => {
  const [host, second, third] = [await player(browser), await player(browser), await player(browser)];
  await host.goto("/");
  await openGame(host, { name: "Kelime Yarışı", section: "Kelime oyunları" });
  await expect(host.getByRole("radio", { name: "10 kelime" })).toBeChecked();
  await host.getByRole("button", { name: "Arkadaşlarla oyna" }).click();
  await host.getByRole("radio", { name: "15 kelime" }).click();
  await host.getByRole("button", { name: /^Kategoriler/ }).click();
  await expect(host.getByRole("checkbox", { name: "Hepsi (karışık)" })).toBeChecked();
  await host.getByRole("checkbox", { name: "Hayvanlar" }).click();
  await host.getByRole("checkbox", { name: "Spor ve oyun" }).click();
  await expect(host.getByRole("checkbox", { name: "Hepsi (karışık)" })).not.toBeChecked();
  await host.getByRole("button", { name: "Tamam" }).click();
  await host.getByRole("button", { name: /^Kelime seviyesi/ }).click();
  await host.getByRole("checkbox", { name: "Kolay" }).click();
  await host.getByRole("button", { name: "Tamam" }).click();
  await host.getByLabel("Takma adın").fill("Ayla");
  await host.getByRole("button", { name: "Oda kur" }).click();
  const seats = host.getByTestId("lobby-seats").getByRole("listitem");
  await expect(seats).toHaveCount(1);
  await expect(host.getByText("15 kelime")).toBeVisible();
  const code = (await host.getByRole("heading", { name: /^Oda/ }).textContent())!.replace(/\D/g, "");
  for (const [page, name] of [[second, "Barış"], [third, "Ceren"]] as const) {
    await page.goto(`/?oda=${code}`);
    await page.getByLabel("Takma adın").fill(name);
    await page.getByRole("button", { name: "Katıl" }).click();
  }
  await expect(seats).toHaveCount(3);
  // Katılan da neyle oynayacağını görür.
  await expect(third.getByText("Kategoriler: Hayvanlar, Spor ve oyun · Kelime seviyesi: Kolay")).toBeVisible();
  // Ortadaki çıkar: başlayınca kalan ikisi aynı kelimeyle yarışır, yapay zekâ oturmaz.
  await host.getByRole("button", { name: "Barış oyuncusunu masadan çıkar" }).click();
  await expect(seats).toHaveCount(2);
  await host.getByRole("button", { name: /Oyunu başlat/ }).click();
  for (const page of [host, third]) await expect(page.getByText("Kelime 1/15")).toBeVisible();
  await expect(third.getByTestId("module-table")).toContainText("Ayla");
  await third.getByRole("button", { name: "Pas", exact: true }).click();
  await expect(host.getByTestId("module-table")).toContainText("pas dedi");
  // Kategori 10 saniye sonra harflerin üstünde herkese görünür.
  for (const page of [host, third]) await expect(page.getByText(/^Kategori: (Hayvanlar|Spor ve oyun)$/)).toBeVisible({ timeout: 15_000 });
  for (const page of [host, second, third]) await page.context().close();
});
