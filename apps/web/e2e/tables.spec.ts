import { expect, test, type Browser, type Page } from "@playwright/test";
import { audit, report, type Problem } from "./audit";
import { expectHome, reload } from "./helpers";
import { GAMES, openGame, plateClipped, playRound, reactionsClipped, reactionsCovered, table } from "./tableGames";

/**
 * King dışındaki oyunlar: her biri için sayfa, kurallar, ayarlar ve masa (erişilebilirlik), internetsiz
 * bir el, iki tarayıcıyla çevrimiçi. Oyun listesi ve hamleler `tableGames.ts`'te.
 */

test.use({ reducedMotion: "reduce" });
// Her sınama kendi masasını ya da odasını kurar: aynı anda koşabilirler (18 oyunda süreyi yarıdan aza indirir).
test.describe.configure({ mode: "parallel" });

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
        expect(await reactionsCovered(page)).toBeNull();
      }
      // Maç bu kadar hamlede bitmiş olabilir (Pis Yedili'de yaklaşık %7): biten maçın kaydı yoktur, yenisi başlar.
      const saved = await page.evaluate(() => Object.keys(localStorage).some((key) => /^king\.games\..+\.table$/.test(key)));
      if (!saved) await page.getByRole("button", { name: "Tekrar oyna" }).click();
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

    test("yan telefonda kutum ve tepki düğmeleri kesilmez", async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: 740, height: 360 });
      await page.addInitScript(() => localStorage.setItem("king.settings", JSON.stringify({ speed: "instant" })));
      await page.goto("/");
      await openGame(page, game);
      await page.getByRole("button", { name: /^Oyna/ }).click();
      await expect(table(page)).toBeVisible();
      const clipped = new Set<string>();
      for (let i = 0; i < 12; i++) {
        for (const [width, height] of [[740, 360], [667, 375], [844, 390], [915, 412]] as const) {
          await page.setViewportSize({ width, height });
          // Yavaş makinede yerleşim yeni boya geç oturur (GitHub, 26.12.2026): ancak 1 sn sonra da kesikse hatadır.
          let found = [""];
          for (let wait = 0; found.length > 0 && wait < 10; wait++) {
            await page.waitForTimeout(wait === 0 ? 60 : 100);
            // El ya da ıstaka da ekranın içinde kalır.
            const low = await page.evaluate(() => Math.round(Math.max(0, ...[...document.querySelectorAll("[data-fan], [data-my-hand], [data-zone=hand]")].map((el) => el.getBoundingClientRect().bottom)) - innerHeight));
            found = [await reactionsClipped(page), await plateClipped(page), low > 1 ? `el ${low} px aşağıda` : null].filter((f) => f !== null);
          }
          for (const f of found) clipped.add(`${width}×${height} ${f}`);
        }
        await game.step(page);
      }
      expect([...clipped]).toEqual([]);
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
      // Dört kişide misafir kurucunun karşısına (kendi sağındaki boş koltuğa) geçer: eş seçimi; oyun yeni koltuklarla sürer.
      const right = guest.getByTestId("lobby-seats").getByRole("listitem").filter({ hasText: "Sağında" });
      if ((await right.count()) > 0) {
        await right.getByRole("button", { name: "Buraya geç" }).click();
        await expect(host.getByTestId("lobby-seats").getByRole("listitem").filter({ hasText: "Barış" })).toContainText("Karşında");
      }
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

// Elde az kart varken plaka elin boş üst kısmına iner; elin kutusu düğmelere dokunmayı yutuyordu.
test("Pişti: dik telefonda emoji ve hazır söz gönderilir", async ({ page }) => {
  const pisti = GAMES.find((g) => g.name === "Pişti")!;
  await page.goto("/");
  await openGame(page, pisti);
  await page.getByRole("button", { name: /^Oyna/ }).click();
  const buttons = page.getByTestId("reaction-buttons").getByRole("button");
  for (const i of [0, 1]) {
    await buttons.nth(i).click();
    await page.getByTestId("reaction-panel").locator("[data-reaction]").first().click();
    await expect(page.getByTestId("reaction-bubble").first()).toBeVisible();
  }
});

test("davet ederken oyun seçilir; kabul eden o oyunun masasına gelir", async ({ browser }) => {
  const tag = Math.floor(Math.random() * 1e6).toString(36);
  const [ali, banu] = [await player(browser, `Ali-${tag}`), await player(browser, `Banu-${tag}`)];
  await ali.goto("/");
  await banu.goto("/");
  await ali.getByRole("button", { name: /çevrimiçi: oyuncu listesini aç/ }).click();
  await ali.getByRole("button", { name: `Banu-${tag} oyuncusunu davet et` }).click();
  await ali.getByRole("dialog").getByRole("button", { name: "Okey" }).click();
  await ali.getByRole("button", { name: "Davet gönder" }).click();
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

test("ana ekran: öbür yarım oyunlar tek düğmenin listesinde, seçilen kaldığı yerden sürer", async ({ page }) => {
  await page.goto("/");
  for (const game of [{ name: "Okey", section: "Taş oyunları" }, { name: "Tavla", section: "Tahta oyunları" }]) {
    await openGame(page, game);
    await page.getByRole("button", { name: /^Oyna/ }).click();
    await expect(table(page)).toBeVisible();
    await page.goto("/");
  }
  await expect(page.getByRole("button", { name: /^Devam et Tavla/ })).toBeVisible();
  await page.getByRole("button", { name: /^Yarım kalan oyunlar\s*1/ }).click();
  const problems: Problem[] = [];
  await audit(page, "yarım kalan oyunlar", problems);
  expect(problems, report(problems)).toEqual([]);
  await page.getByRole("dialog").getByRole("button", { name: /^Okey/ }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(table(page)).toBeVisible();
});

/** Hareketler açıkken (varsayılan ayarlarla) gerçek parmak hareketi: birim testlerinde boy ve çizim yok. */
test("Tavla › parmakla zar atılır, pul sürüklenir, rakip kendi oynar", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "no-preference" });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    localStorage.setItem("king.unfinishedWiped", "1");
    localStorage.setItem("king.settings", JSON.stringify({ animSpeed: 9, sound: false, tavlaConfirm: true }));
  });
  await page.goto("/");
  const tavla = GAMES.find((g) => g.name === "Tavla")!;
  await openGame(page, tavla);
  await page.getByRole("button", { name: /^Oyna/ }).click();
  await expect(table(page)).toBeVisible();
  // Başlangıç zarı rastgele: başlangıç dizilişi, sıra bende, zar atılacak.
  const saved = await page.evaluate(() => {
    const t = JSON.parse(localStorage.getItem("king.games.tavla.table")!) as { state: Record<string, unknown>; savedAt: number };
    const start = Array.from({ length: 26 }, (_, i) => ({ 24: 2, 13: 5, 8: 3, 6: 5 })[i] ?? 0);
    Object.assign(t.state, { turn: 0, step: "roll", dice: [], opening: null, sides: [start, start], events: [], rng: 5 });
    return JSON.stringify({ ...t, savedAt: Date.now() });
  });
  await page.addInitScript((t) => {
    if (sessionStorage.getItem("hazir")) return;
    sessionStorage.setItem("hazir", "1");
    localStorage.setItem("king.games.tavla.table", t);
  }, saved);
  await reload(page);
  await page.getByRole("button", { name: /Devam et/ }).first().click();
  const board = page.getByRole("group", { name: "Tavla tahtası" });
  const roll = page.getByRole("button", { name: "Zar at", exact: true });
  await expect(roll).toBeEnabled();
  const box = (await board.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.75);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.3, { steps: 5 });
  await page.mouse.up();
  const movable = board.getByRole("button", { name: /oynanabilir/ });
  await expect(movable.first()).toBeVisible();
  // İlk oynanabilir pul tutulunca gidebileceği yerler yanar; oraya bırakınca pul orada durur.
  const from = (await movable.first().boundingBox())!;
  const low = from.y > box.y + box.height / 2;
  await page.mouse.move(from.x + from.width / 2, low ? from.y + from.height - 40 : from.y + 40);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, box.y + box.height / 2, { steps: 5 });
  const target = board.getByRole("button", { name: /buraya gidebilir/ }).first();
  const point = (await target.getAttribute("data-point"))!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(board.locator(`[data-point="${point}"]`)).toHaveAccessibleName(/senin pulun/);
  await expect(page.getByRole("button", { name: "Geri al" })).toBeVisible();
  // Kalan zarlar tek dokunuşla; sıra rakibe geçer, o oynayınca zar yine bende.
  for (let i = 0; i < 4 && !(await page.getByRole("button", { name: "Tamam" }).isEnabled()); i++) await movable.first().click();
  await page.getByRole("button", { name: "Tamam" }).click();
  await expect(roll).toBeEnabled({ timeout: 15_000 });
  expect(errors).toEqual([]);
  await context.close();
});
