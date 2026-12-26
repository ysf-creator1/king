import { expect, test, type Page } from "@playwright/test";
import { humanStep, openKing } from "../e2e/helpers";
import { openHandTable, saveBatak } from "../e2e/openHand";
import { GAMES, openGame, table } from "../e2e/tableGames";
import { FINISHING, saveTable } from "../e2e/finishing";

/**
 * Vitrin: her oyunun masası, bilgisayara karşı, her ekran boyunda (proje: telefon, yatay, bilgisayar)
 * iki anda fotoğraflanır: masa açılınca ve birkaç hamle sonra. `npm run vitrin` bu dosyayı çalıştırır
 * ve resimleri tek sayfada (vitrin-sonuc/index.html) önceki çalıştırmayla yan yana gösterir.
 *
 * Dağıtımlar sabit tohumla gelir (Math.random ve crypto.getRandomValues tohumlu): iki çalıştırmada
 * aynı eller çıkar, böylece değişen ekranlar "değişti" diye işaretlenebilir.
 */

const OUT = process.env.VITRIN_OUT ?? "vitrin-sonuc/yeni";
/** Kaç insan hamlesinden sonra ikinci resim çekilir. */
const STEPS = 6;

test.use({ reducedMotion: "reduce" });

/** Ek ayarlar (ör. büyük kart): `VITRIN_AYAR='{"cardSize":"large"}'`. */
const EXTRA = JSON.parse(process.env.VITRIN_AYAR ?? "{}") as Record<string, unknown>;

/** iPhone ev çubuğu payını taklit et (Chrome'da env(safe-area-inset-bottom) hep 0): `VITRIN_IPHONE=1`. */
const IPHONE_BOTTOM = process.env.VITRIN_IPHONE ? "34px" : "";

test.beforeEach(async ({ page }) => {
  if (IPHONE_BOTTOM) {
    await page.addInitScript((inset) => {
      document.addEventListener("DOMContentLoaded", () => {
        const style = document.createElement("style");
        style.textContent = `:root { --safe-bottom: ${inset} !important; }`;
        document.head.append(style);
      });
    }, IPHONE_BOTTOM);
  }
  await page.addInitScript((extra) => {
    localStorage.setItem("king.settings", JSON.stringify({ speed: "instant", ...extra }));
    let s = 20261220;
    const next = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    Math.random = next;
    crypto.getRandomValues = <T extends ArrayBufferView | null>(array: T): T => {
      if (array) {
        const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(next() * 256);
      }
      return array;
    };
  }, EXTRA);
});

async function shoot(page: Page, project: string, file: string): Promise<void> {
  // Uçuşlar ve bot hamleleri dursun.
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${project}/${file}.png` });
}

test("00_Ana ekran", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Oyunhane" })).toBeVisible();
  await shoot(page, info.project.name, "00_Ana ekran_menü");
  for (const section of ["Kart oyunları", "Taş oyunları", "Tahta oyunları", "Kelime oyunları"]) {
    await page.getByRole("button", { name: section }).click();
    await shoot(page, info.project.name, `00_Ana ekran_${section}`);
    await page.getByRole("button", { name: "Geri" }).click();
  }
});

test("01_King", async ({ page }, info) => {
  await page.goto("/");
  await openKing(page);
  await page.getByRole("button", { name: "Masa ayarları" }).click();
  await page.getByRole("button", { name: "Oyunu başlat" }).click();
  await expect(page.getByRole("group", { name: "Elin" })).toBeVisible();
  await shoot(page, info.project.name, "01_King_başta");
  for (let i = 0; i < 4; i++) await humanStep(page);
  await shoot(page, info.project.name, "01_King_oyunda");
  // İkinci elin ortası: plakalarda alınan/en çok ve el içi puan görünsün.
  test.setTimeout(60_000);
  for (let i = 0; i < 40 && !(await humanStep(page)); i++);
  await page.getByRole("button", { name: "Sonraki el" }).click();
  for (let i = 0; i < 4; i++) await humanStep(page);
  await shoot(page, info.project.name, "01_King_ikinci el");
});

GAMES.forEach((game, i) => {
  const id = String(i + 2).padStart(2, "0");
  test(`${id}_${game.name}`, async ({ page }, info) => {
    test.setTimeout(60_000);
    await page.goto("/");
    await openGame(page, game);
    await page.getByRole("button", { name: /^Oyna/ }).click();
    await expect(table(page)).toBeVisible();
    await shoot(page, info.project.name, `${id}_${game.name}_başta`);
    for (let n = 0; n < STEPS; n++) {
      await game.step(page);
      await page.waitForTimeout(150);
    }
    await shoot(page, info.project.name, `${id}_${game.name}_oyunda`);
  });
});

// Eşli Batak'ta yere açılan el: ihale bende (sıra eşimin elinde), sağdaki rakipte ve eşimde.
for (const [who, declarer, plays] of [
  ["ihale bende", 0, 2],
  ["ihale rakipte", 3, 1],
  ["ihale eşimde", 2, 1],
] as const) {
  test(`30_Eşli Batak ${who}`, async ({ page }, info) => {
    await saveBatak(page, openHandTable(declarer, plays));
    // Eşim oynarken masa kendiliğinden ilerler: resim ilk elde çekilsin.
    if (declarer === 2) await page.addInitScript(() => localStorage.setItem("king.settings", JSON.stringify({ animSpeed: 1, speed: "slow" })));
    await page.goto("/");
    await page.getByRole("button", { name: /^Devam et/ }).click();
    await expect(table(page)).toBeVisible();
    await shoot(page, info.project.name, `30_Eşli Batak_${who}`);
  });
}

test("31_Kademe", async ({ page }, info) => {
  test.setTimeout(60_000);
  // Okey'de 6 Zor galibiyet (Kalfa, Usta'ya 6/15) ve birkaç rozet: eski sonuçlar ilk açılışta sessizce sayılır.
  await page.addInitScript(() => {
    if (localStorage.getItem("king.games.results")) return;
    const at = new Date(2026, 11, 1, 12).getTime();
    const results = Array.from({ length: 6 }, (_, i) => ({ game: "okey", endedAt: at + i * 864e5, level: "hard", players: 4, won: i !== 2, cast: ["sabri", "gul", "hasmet"], beatBy: i === 2 ? ["sabri"] : [] }));
    localStorage.setItem("king.games.results", JSON.stringify(results));
  });
  await page.goto("/");
  await openGame(page, GAMES[0]!);
  await expect(page.getByTestId("rank-row")).toBeVisible();
  await shoot(page, info.project.name, "31_Kademe_oyun sayfası");
  await page.getByTestId("rank-row").click();
  await expect(page.getByRole("heading", { name: "Kademeler ve rozetler" })).toBeVisible();
  await shoot(page, info.project.name, "31_Kademe_rozetler");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Oyna/ }).click();
  await expect(table(page)).toBeVisible();
  await page.locator("[data-character]").first().click();
  await expect(page.getByTestId("character-record")).toBeVisible();
  await shoot(page, info.project.name, "31_Kademe_karakter kartı");
});

test("32_Tepkiler", async ({ page }, info) => {
  test.setTimeout(60_000);
  await page.goto("/");
  await openGame(page, GAMES[0]!);
  await page.getByRole("button", { name: /^Oyna/ }).click();
  await expect(table(page)).toBeVisible();
  await page.getByRole("button", { name: "Emoji ya da çıkartma gönder" }).click();
  await expect(page.getByTestId("reaction-panel")).toBeVisible();
  await shoot(page, info.project.name, "32_Tepkiler_animasyonlar");
  await page.getByTestId("reaction-panel").locator('[data-reaction="s-duvar"]').click();
  await expect(page.getByTestId("reaction-bubble")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${info.project.name}/32_Tepkiler_balon.png` });
});

test("33_Ayarlar", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Ayarlar" }).click();
  await expect(page.getByRole("heading", { name: "Ayarlar" })).toBeVisible();
  await shoot(page, info.project.name, "33_Ayarlar_ortak");
});

// Eli ya da oyunu bitiren anlar: "Eli bitir" düğmesi, tavlada Geri al/Tamam, kesinleşen oyun.
for (const [name, moment] of Object.entries(FINISHING)) {
  test(`34_Bitiş ${name}`, async ({ page }, info) => {
    await saveTable(page, moment);
    await page.goto("/");
    await page.getByRole("button", { name: /^Devam et/ }).click();
    await expect(table(page)).toBeVisible();
    for (const tap of moment.taps ?? []) await page.getByRole("button", { name: tap }).first().click();
    // Bilgisayarın cevabı yazıyı kapatmadan.
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/${info.project.name}/34_Bitiş_${name}.png` });
  });
}
