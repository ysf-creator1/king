import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { audit, report, type Problem } from "./audit";

const SERVER = "http://127.0.0.1:8788";
const key = () => readFileSync(join(tmpdir(), "oyunhane-e2e", "defter-anahtar.txt"), "utf8").trim();
const dayi = (page: Page) => page.getByRole("button", { name: /^Dayı'ya söyle/ });

test("Dayı'ya söyle: not defterime düşer, cevabı oyuncunun zarfına gelir", async ({ page, browser }) => {
  const problems: Problem[] = [];
  const text = `Taşlar büyüsün ${Date.now()}`;
  await page.goto("/");
  await audit(page, "ana ekran", problems);
  await dayi(page).click();
  await page.getByLabel("Nerede?").selectOption("cards");
  await page.getByRole("textbox", { name: "Notun" }).fill(text);
  await page.locator("input[type=file]").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
  await expect(page.getByRole("button", { name: "Görüntüyü çıkar" })).toBeVisible();
  await audit(page, "not formu", problems);
  await page.getByRole("button", { name: "Dayı'ya ilet" }).click();
  await expect(page.getByText("Eyvallah!")).toBeVisible();
  await audit(page, "teşekkür", problems);
  await page.getByRole("button", { name: "Notlarım" }).click();
  await expect(page.getByText("Gönderildi")).toBeVisible();

  // Defter: yalnız anahtarla; not görüntüsüyle görünür, cevaplanır.
  const admin = await (await browser.newContext({ locale: "tr-TR" })).newPage();
  await admin.goto(`${SERVER}/api/defter#k=${key()}`);
  const card = admin.locator(".not", { hasText: text });
  await expect(card).toContainText("Tüm kart oyunları");
  await expect(card.locator("img")).toHaveAttribute("src", /^blob:/);
  await card.getByRole("button", { name: "Yapalım" }).click();
  await admin.getByRole("tab", { name: /^Yapılacak/ }).click();
  await admin.locator(".not", { hasText: text }).getByRole("button", { name: "Yapıldı", exact: true }).click();
  await admin.getByRole("textbox", { name: "Cevap" }).fill("Oldu, eline sağlık.");
  await admin.getByRole("button", { name: "Gönder" }).click();
  await admin.getByRole("tab", { name: /^Yapıldı/ }).click();
  await expect(admin.locator(".not", { hasText: text })).toContainText("Oldu, eline sağlık.");
  await admin.context().close();

  await page.reload();
  const mail = page.getByRole("button", { name: /Dayı'dan haber var/ });
  await expect(mail).toBeVisible();
  await expect(page.getByText("Söylediğin yapıldı!")).toBeVisible();
  await mail.click();
  await expect(page.getByText("Oldu, eline sağlık.")).toBeVisible();
  await audit(page, "gelen kutusu", problems);
  await page.keyboard.press("Escape");
  await expect(mail).toHaveCount(0);
  expect(problems, report(problems)).toEqual([]);
});

test("Dayı'ya söyle: internetsiz not bekler, bağlanınca gider", async ({ page, context }) => {
  await page.goto("/");
  await dayi(page).waitFor();
  await context.setOffline(true);
  await dayi(page).click();
  await page.getByRole("textbox", { name: "Notun" }).fill("İnternetsiz yazdım");
  await page.getByRole("button", { name: "Dayı'ya ilet" }).click();
  await expect(page.getByText("Şu an internet yok.")).toBeVisible();
  await page.getByRole("button", { name: "Notlarım" }).click();
  await expect(page.getByText("Gönderilmeyi bekliyor")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText("Gönderildi")).toBeVisible();
});

test("Dayı masada: not masanın hâliyle gider; çarpı kaldırır, Geri gel getirir", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("king.settings", JSON.stringify({ speed: "instant" })));
  await page.goto("/");
  await page.getByRole("button", { name: "Taş oyunları" }).click();
  await page.getByRole("button", { name: /^Okey/ }).first().click();
  await page.getByRole("button", { name: /^Oyna/ }).click();
  const corner = page.getByTestId("dayi-corner");
  await corner.getByRole("button", { name: "Dayı'ya söyle" }).click();
  await page.getByRole("radio", { name: "Bir sorun var" }).click();
  await expect(page.getByLabel("Nerede?")).toHaveValue("okey");
  await page.getByRole("textbox", { name: "Notun" }).fill("Taş çekemedim");
  const sent = page.waitForRequest((r) => r.url().endsWith("/api/not"));
  await page.getByRole("button", { name: "Dayı'ya ilet" }).click();
  const body = JSON.parse((await sent).postData()!) as { yer: string; masa: { oyun: string; masa: object } };
  expect(body.yer).toBe("okey");
  expect(body.masa.oyun).toBe("okey");
  expect(body.masa.masa).toBeTruthy();
  await page.getByRole("button", { name: "Tamam" }).click();
  await page.getByRole("button", { name: "Dayı'yı kaldır" }).click();
  await expect(corner).toHaveCount(0);
  await page.getByRole("button", { name: "Geri gel" }).click();
  await expect(corner).toBeVisible();
});
