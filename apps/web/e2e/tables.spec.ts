import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { audit, report, type Problem } from "./audit";
import { expectHome, reload } from "./helpers";

/**
 * King dışındaki oyunlar: her biri için sayfa, kurallar, ayarlar ve masa (erişilebilirlik), internetsiz
 * bir el, iki tarayıcıyla çevrimiçi. Yeni oyun `GAMES`'e bir satır ve bir `step` ekler.
 */
interface Game {
  readonly name: string;
  readonly section: string;
  /** Sıra oyuncudaysa bir hamle yapar. */
  step(page: Page): Promise<unknown>;
  /** Bir el uzun sürüyor (tavlada bütün pullar toplanır): testlere daha çok süre. */
  readonly slow?: boolean;
}

/** Görünür ve etkinse dokunur; tam o anda değiştiyse sonraki turda yeniden denenir. */
async function tap(page: Page, name: string | RegExp): Promise<boolean> {
  const button = page.getByRole("button", { name, exact: typeof name === "string" }).first();
  try {
    // Düğme iki denetim arasında kaybolabilir: isEnabled süresiz beklemesin.
    if (!(await button.isVisible()) || !(await button.isEnabled({ timeout: 500 }))) return false;
    await button.click({ timeout: 1000 });
    return true;
  } catch {
    return false;
  }
}

const GAMES: readonly Game[] = [
  {
    name: "Okey",
    section: "Taş oyunları",
    async step(page) {
      if (await tap(page, "Bitir")) return;
      if (await tap(page, "Taş çek")) return;
      // Taş seçili kaldıysa (önceki "At" dokunuşu sıra değişirken boşa gittiyse) yalnız atılır.
      if (await page.getByText("Şimdi At düğmesine dokun").isVisible()) {
        await tap(page, "At");
        return;
      }
      if (!(await page.getByText("Atacağın taşa dokun").isVisible())) return;
      try {
        await page.getByRole("group", { name: "Istakan" }).getByRole("button").last().click({ timeout: 1000 });
      } catch {
        return;
      }
      await tap(page, "At");
    },
  },
  {
    name: "101",
    section: "Taş oyunları",
    async step(page) {
      if (await tap(page, "Taş çek")) return;
      if (await tap(page, /ile aç$|çiftle aç$|^Hepsini aç$|^Yere indir$/)) return;
      if (await page.getByText("Şimdi At düğmesine dokun").isVisible()) {
        await tap(page, "At");
        await tap(page, "Yine de at");
        return;
      }
      if (!(await page.getByText("Atacağın taşa dokun").isVisible())) return;
      try {
        await page.getByRole("group", { name: "Istakan" }).getByRole("button").last().click({ timeout: 1000 });
      } catch {
        return;
      }
      await tap(page, "At");
      await tap(page, "Yine de at");
    },
  },
  {
    name: "Batak",
    section: "Kart oyunları",
    async step(page) {
      if (await tap(page, /^\d+ de$/)) return;
      if (await tap(page, /olsun$/)) return;
      const card = page.getByRole("group", { name: "Elin" }).locator("button:not([aria-disabled])").first();
      if (!(await page.getByText(/^Sıra sende/).isVisible()) || !(await card.isVisible())) return;
      try {
        // Seçip ikinci dokunuşla oynar (varsayılan oynama biçimi).
        await card.click({ timeout: 1000 });
        await card.click({ timeout: 1000 });
      } catch {
        return;
      }
    },
  },
  {
    name: "Tavla",
    section: "Tavla",
    slow: true,
    async step(page) {
      if (await tap(page, "Zar at")) return;
      if (await tap(page, "Tamam")) return;
      const board = page.getByRole("group", { name: "Tavla tahtası" });
      for (const what of ["oynanabilir", "buraya gidebilir"]) {
        const point = board.getByRole("button", { name: new RegExp(what) }).first();
        if (!(await point.isVisible())) return;
        try {
          await point.click({ timeout: 1000 });
        } catch {
          return;
        }
      }
    },
  },
  {
    name: "Turnuva tavlası",
    section: "Tavla",
    slow: true,
    async step(page) {
      if (await tap(page, /^Kabul et/)) return;
      if (await tap(page, "Zar at")) return;
      if (await tap(page, "Tamam")) return;
      const board = page.getByRole("group", { name: "Tavla tahtası" });
      for (const what of ["oynanabilir", "buraya gidebilir"]) {
        const point = board.getByRole("button", { name: new RegExp(what) }).first();
        if (!(await point.isVisible())) return;
        try {
          await point.click({ timeout: 1000 });
        } catch {
          return;
        }
      }
    },
  },
  {
    name: "Kız tavlası",
    section: "Tavla",
    async step(page) {
      await tap(page, "Zar at");
    },
  },
  {
    name: "Pişti",
    section: "Kart oyunları",
    step: playCard,
  },
  {
    name: "Papaz Kimde",
    section: "Kart oyunları",
    async step(page) {
      await tap(page, /\. kartı çek$/);
    },
  },
  {
    name: "3-5-8",
    section: "Kart oyunları",
    slow: true,
    async step(page) {
      if (await tap(page, /olsun$/)) return;
      // Gömme: kartlar tek dokunuşla seçilir, dört olunca "Göm" etkinleşir.
      if (await tap(page, /^Göm/)) return;
      if (await page.getByRole("button", { name: /^Göm/ }).isVisible()) {
        const card = page.getByRole("group", { name: "Elin" }).locator('button:not([aria-disabled]):not([aria-label*="seçili"])').first();
        const point = await visiblePoint(card).catch(() => null);
        if (point) await page.mouse.click(point.x, point.y);
        return;
      }
      await playCard(page);
    },
  },
  {
    name: "Pis Yedili",
    section: "Kart oyunları",
    async step(page) {
      if (await tap(page, /olsun$/)) return;
      if (await tap(page, "Pas")) return;
      if (await playCard(page)) return;
      await tap(page, /kart çek$/i);
    },
  },
];

/** Elden oynanabilen ilk kartı seçip ikinci dokunuşla oynar. Oynadıysa true. */
async function playCard(page: Page): Promise<boolean> {
  const card = page.getByRole("group", { name: "Elin" }).locator("button:not([aria-disabled])").first();
  // Sıra bende değilken (ya da el yerde dururken) bütün kartlar aria-disabled.
  if (!(await card.isVisible())) return false;
  try {
    // Yelpazede kart eğik ve komşusunun altında: görünen bir noktasına dokunulur (seçilince kart kalkar, yeniden bulunur).
    for (let i = 0; i < 2; i++) {
      const point = await visiblePoint(card);
      if (point === null) return false;
      await page.mouse.click(point.x, point.y);
    }
    return true;
  } catch {
    return false;
  }
}

/** Öğenin üstünde başka öğe olmayan bir nokta (sayfa koordinatı); yoksa null. */
async function visiblePoint(locator: Locator): Promise<{ x: number; y: number } | null> {
  const find = (el: Element) => {
    const box = el.getBoundingClientRect();
    for (let fy = 0.5; fy < 0.95; fy += 0.15)
      for (let fx = 0.1; fx < 0.95; fx += 0.1) {
        const x = box.left + box.width * fx;
        const y = box.top + box.height * fy;
        if (el.contains(document.elementFromPoint(x, y))) return { x, y };
      }
    return null;
  };
  return locator.evaluate(find, undefined, { timeout: 1000 });
}

const table = (page: Page) => page.getByTestId("module-table");

async function openGame(page: Page, game: Game): Promise<void> {
  await page.getByRole("button", { name: game.section }).click();
  await page.getByRole("button", { name: new RegExp(`^${game.name}`) }).click();
  await expect(page.getByRole("heading", { name: game.name, level: 1 })).toBeVisible();
}

/** Özet görünene kadar oynar (el ya da oyun sonu). */
async function playRound(pages: readonly Page[], game: Game): Promise<void> {
  for (let i = 0; i < 2000; i++) {
    const done = await Promise.all(pages.map((p) => p.getByRole("dialog").isVisible()));
    if (done.every(Boolean)) return;
    for (const page of pages) await game.step(page);
    await pages[0]!.waitForTimeout(15);
  }
  throw new Error(`${game.name}: el bitmedi`);
}

test.use({ reducedMotion: "reduce" });

for (const game of GAMES) {
  test.describe(game.name, () => {
    test("ekranlar erişilebilir", async ({ page }) => {
      test.setTimeout(game.slow ? 240_000 : 90_000);
      const problems: Problem[] = [];
      await page.addInitScript(() => localStorage.setItem("king.settings", JSON.stringify({ speed: "instant" })));
      await page.goto("/");
      await openGame(page, game);
      await audit(page, "oyun sayfası", problems);
      await page.getByRole("button", { name: "Kurallar" }).click();
      await audit(page, "kurallar", problems);
      await page.getByRole("button", { name: "Geri" }).click();
      await page.getByRole("button", { name: "Masa ayarları" }).click();
      await audit(page, "masa ayarları", problems);
      await page.getByRole("button", { name: "Geri" }).click();
      await page.getByRole("button", { name: /^Oyna/ }).click();
      await expect(table(page)).toBeVisible();
      await page.waitForTimeout(800);
      await audit(page, "masa", problems);
      await page.getByRole("button", { name: "Menü" }).click();
      await audit(page, "masa menüsü", problems);
      await page.getByRole("button", { name: "Kapat" }).last().click();
      await playRound([page], game);
      await audit(page, "el özeti", problems);
      expect(problems, report(problems)).toEqual([]);
    });

    test("internetsiz bir el oynanır, yenileyince kaldığı yerden sürer", async ({ page, context }) => {
      test.setTimeout(game.slow ? 240_000 : 90_000);
      await page.addInitScript(() => localStorage.setItem("king.settings", JSON.stringify({ speed: "instant" })));
      await page.goto("/");
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
      });
      await context.setOffline(true);
      await reload(page);
      const failed: string[] = [];
      const workers: string[] = [];
      page.on("requestfailed", (req) => failed.push(req.url()));
      page.on("worker", (w) => workers.push(w.url()));
      await openGame(page, game);
      await page.getByRole("button", { name: /^Oyna/ }).click();
      for (let i = 0; i < 12; i++) {
        await game.step(page);
        await page.waitForTimeout(40);
      }
      await reload(page);
      await page.getByRole("button", { name: /Devam et/ }).click();
      await expect(table(page)).toBeVisible();
      await playRound([page], game);
      expect(workers.some((url) => url.includes("tables.worker"))).toBe(true);
      expect(failed).toEqual([]);
      // Geri: masa → oyun sayfası. Masanın geçmiş kaydı yazılmadan basılırsa uygulamadan çıkar.
      await expect.poll(() => page.evaluate(() => (history.state as { depth?: number } | null)?.depth ?? 0)).toBeGreaterThan(0);
      await page.goBack();
      await expect(page.getByRole("heading", { name: game.name, level: 1 })).toBeVisible();
    });

    test("iki cihaz aynı masada bir el oynar", async ({ browser }) => {
      test.setTimeout(game.slow ? 300_000 : 120_000);
      const [host, guest] = [await player(browser, "Ayla"), await player(browser, "Barış")];
      await host.goto("/");
      await openGame(host, game);
      await host.getByRole("button", { name: "Arkadaşlarla oyna" }).click();
      // İki kişilik oyunda (Tavla) boş koltuk olmaz: yapay zekâ seçimi yok.
      const easy = host.getByRole("radio", { name: "Kolay" });
      if (await easy.isVisible()) await easy.click();
      await host.getByRole("button", { name: "Oda kur" }).click();
      const title = host.getByRole("heading", { name: /^Oda \d{3} \d{3}$/ });
      await expect(title).toBeVisible();
      await expect(host.getByText(game.name, { exact: true })).toBeVisible();
      await guest.goto(`/?oda=${(await title.textContent())!.replace(/\D/g, "")}`);
      await guest.getByRole("button", { name: "Katıl" }).click();
      await expect(host.getByTestId("lobby-seats")).toContainText("Barış");
      await host.getByRole("button", { name: /Oyunu başlat/ }).click();
      for (const page of [host, guest]) await expect(table(page)).toHaveAttribute("data-game", /.+/);
      await expect(host.locator("[data-seat]").filter({ hasText: "Barış" })).toBeVisible();
      await expect(guest.locator("[data-seat]").filter({ hasText: "Ayla" })).toBeVisible();

      for (let i = 0; i < 6; i++) for (const page of [host, guest]) await game.step(page);
      await reload(guest);
      await guest.getByRole("button", { name: /Çevrimiçi odaya dön/ }).click();
      await expect(table(guest)).toBeVisible();
      await playRound([host, guest], game);
      await host.context().close();
      await guest.context().close();
    });
  });
}

async function player(browser: Browser, name: string): Promise<Page> {
  const context = await browser.newContext({ baseURL: "http://localhost:4173", reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.addInitScript((n) => {
    localStorage.setItem("king.settings", JSON.stringify({ speed: "instant" }));
    localStorage.setItem("king.online.name", n);
  }, name);
  return page;
}

test("davet ederken oyun seçilir; kabul eden o oyunun masasına gelir", async ({ browser }) => {
  const tag = Math.floor(Math.random() * 1e6).toString(36);
  const [ali, banu] = [await player(browser, `Ali-${tag}`), await player(browser, `Banu-${tag}`)];
  await ali.goto("/");
  await banu.goto("/");
  await ali.getByRole("button", { name: /çevrimiçi: oyuncu listesini aç/ }).click();
  await ali.getByRole("button", { name: `Banu-${tag} oyuncusunu davet et` }).click();
  await ali.getByRole("dialog").getByRole("button", { name: "Okey" }).click();
  await expect(ali.getByRole("heading", { name: /^Oda \d{3} \d{3}$/ })).toBeVisible();
  const offer = banu.getByRole("alertdialog", { name: `Ali-${tag} seni Okey oynamaya çağırıyor` });
  await offer.getByRole("button", { name: "Kabul et" }).click();
  await expect(banu.getByText("Okey", { exact: true })).toBeVisible();
  await expect(ali.getByTestId("lobby-seats")).toContainText(`Banu-${tag}`);
  await ali.getByRole("button", { name: "Odadan çık" }).click();
  await ali.getByRole("button", { name: "Evet, çık" }).click();
  await expectHome(ali);
  await ali.context().close();
  await banu.context().close();
});
