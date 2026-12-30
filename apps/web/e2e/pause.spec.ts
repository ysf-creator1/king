import { expect, test, type Browser, type Page } from "@playwright/test";
import { openKing } from "./helpers";
import { GAMES, openGame, table } from "./tableGames";

/** Ara verme: oyunu durdurma ("Pause" ekranı) ve yerine bot bırakma; bilgisayara karşı ve çevrimiçi. */

const pauseButton = (page: Page) => page.getByRole("button", { name: "Pause", exact: true });
const veil = (page: Page) => page.getByTestId("pause-veil");
const choose = async (page: Page, name: RegExp) => {
  await pauseButton(page).click();
  await page.getByRole("button", { name }).click();
};

async function player(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ baseURL: "http://localhost:4173" });
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem("king.settings", JSON.stringify({ speed: "instant", oneTapPlay: true })));
  return page;
}

test("bilgisayara karşı: durdurunca sayaç işler, sürdürünce masa döner; bot yerime oynar; çıkınca ara kalmaz", async ({ page }) => {
  await page.goto("/");
  await openGame(page, GAMES.find((g) => g.name === "Okey")!);
  await page.getByRole("button", { name: /^Oyna/ }).click();
  await expect(table(page)).toBeVisible();

  await choose(page, /^Oyunu durdur/);
  await expect(veil(page).getByRole("heading", { name: "Pause" })).toBeVisible();
  await expect(veil(page)).toContainText("Oyunu sen durdurdun");
  await expect(veil(page).getByRole("timer")).toHaveText("0 dk 02 sn");
  await veil(page).getByRole("button", { name: "Devam et" }).click();
  await expect(veil(page)).toHaveCount(0);

  await choose(page, /^Bot ile devam et/);
  await page.getByTestId("idle-banner").getByRole("button", { name: "Masaya dön" }).click();
  await expect(page.getByTestId("idle-banner")).toHaveCount(0);

  // Oyundan çıkmak ayrı: dönünce oyun duraklamış gelmez.
  await choose(page, /^Oyunu durdur/);
  await veil(page).getByRole("button", { name: "Oyundan çık" }).click();
  await page.getByRole("button", { name: "Çık", exact: true }).click();
  await expect(veil(page)).toHaveCount(0);
  await page.getByRole("button", { name: /^Devam et/ }).click();
  await expect(table(page)).toBeVisible();
  await expect(veil(page)).toHaveCount(0);
});

test("çevrimiçi: herkes kimin durdurduğunu görür, yalnız o sürdürür; bot bırakan masaya döner", async ({ browser }) => {
  test.setTimeout(60_000);
  const host = await player(browser);
  const guest = await player(browser);
  await host.goto("/");
  await openKing(host);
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

  await choose(guest, /^Oyunu durdur/);
  await expect(veil(host)).toContainText("Barış oyunu durdurdu");
  await expect(veil(host).getByRole("button", { name: /devam et/i })).toHaveCount(0);
  await expect(veil(host).getByRole("timer")).toHaveText(/0 dk 0[1-9] sn/);
  await veil(guest).getByRole("button", { name: "Devam et" }).click();
  for (const page of [host, guest]) await expect(veil(page)).toHaveCount(0);

  await choose(guest, /^Bot ile devam et/);
  await expect(host.locator("[data-seat]").filter({ hasText: "Barış" })).toContainText("Yapay zekâ oynuyor");
  await guest.getByRole("button", { name: "Masaya dön" }).click();
  await expect(host.locator("[data-seat]").filter({ hasText: "Barış" })).not.toContainText("Yapay zekâ oynuyor");
});
