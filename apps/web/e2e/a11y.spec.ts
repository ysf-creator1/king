import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { expectHome, openKing } from "./helpers";

/**
 * Erişilebilirlik denetimi (SPEC §8): her ekranda
 *  - axe-core WCAG 2.1 A/AA kuralları (kontrast, etiketler, roller, başlıklar),
 *  - dokunma alanları ≥ 44 × 44 px. Etkin alan: öğenin kutusu, içinde durduğu <label>
 *    (dokununca odaklanır) ve mutlak konumlu ::before/::after ile genişletilmiş alan.
 *    Yelpazedeki kartlar üst üste bindiği için ölçülmez.
 */
const MIN_TARGET = 44;

interface Problem {
  readonly screen: string;
  readonly kind: string;
  readonly detail: string;
}

async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate((min) => {
    const selector = 'button, a[href], input, select, textarea, [role="button"], [role="switch"], [role="radio"], [role="checkbox"], [role="tab"]';
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
      if (el.closest("[aria-hidden='true'], [inert]") || el.tabIndex < 0 || (el as HTMLButtonElement).disabled) continue;
      // Yelpazedeki kartlar üst üste biner; erişilebilir boyutları FanHand testinde ölçülür.
      if (el.closest("[data-fan]")) continue;
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      let { left, top, right, bottom } = box;
      const label = el.matches("input, select, textarea") ? el.closest("label") : null;
      if (label) {
        const l = label.getBoundingClientRect();
        left = Math.min(left, l.left);
        top = Math.min(top, l.top);
        right = Math.max(right, l.right);
        bottom = Math.max(bottom, l.bottom);
      }
      for (const pseudo of ["::before", "::after"]) {
        const cs = getComputedStyle(el, pseudo);
        if (cs.content === "none" || cs.position !== "absolute") continue;
        const px = (v: string) => (v.endsWith("px") ? Math.max(0, -parseFloat(v)) : 0);
        left = Math.min(left, box.left - px(cs.left));
        top = Math.min(top, box.top - px(cs.top));
        right = Math.max(right, box.right + px(cs.right));
        bottom = Math.max(bottom, box.bottom + px(cs.bottom));
      }
      const r = { width: right - left, height: bottom - top };
      if (r.width + 0.5 < min || r.height + 0.5 < min) {
        const name = el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 40) ?? el.tagName;
        out.push(`${name} (${Math.round(r.width)}×${Math.round(r.height)})`);
      }
    }
    return out;
  }, MIN_TARGET);
}

async function audit(page: Page, screen: string, problems: Problem[]): Promise<void> {
  // Geçiş animasyonları bitsin (kontrast ölçümü yarı saydam ara durumda yanılır).
  await page.waitForTimeout(400);
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  for (const v of result.violations) {
    for (const node of v.nodes) problems.push({ screen, kind: v.id, detail: `${node.target.join(" ")} :: ${node.failureSummary?.split("\n").slice(1).join(" ").trim()}` });
  }
  for (const t of await smallTargets(page)) problems.push({ screen, kind: "target-size-44", detail: t });
}

// Animasyonlar kapalı: koç balonu gibi geç beliren öğeler (bot hamlesinden sonra) "pop" ile
// yarı saydam girer ve axe ara rengi ölçüp kontrastı düşük bulurdu (CI'da 3.55, rastgele).
// Renkler aynıdır; yalnız ara kareler yok olur.
test.use({ reducedMotion: "reduce" });

function report(problems: Problem[]): string {
  return problems.map((p) => `[${p.screen}] ${p.kind}: ${p.detail}`).join("\n");
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("king.settings", JSON.stringify({ speed: "instant" }));
  });
});

test("menü, ayarlar, kurallar, eğitici mod, dersler ve istatistik", async ({ page }) => {
  const problems: Problem[] = [];
  await page.goto("/");
  await expectHome(page);
  await audit(page, "ana ekran", problems);
  for (const section of ["Kart oyunları", "Taş oyunları", "Tavla"]) {
    await page.getByRole("button", { name: section }).click();
    await audit(page, `bölüm: ${section}`, problems);
    await page.getByRole("button", { name: "Geri" }).click();
  }
  await openKing(page);
  await audit(page, "King sayfası", problems);
  await page.goto("/");

  await page.getByRole("button", { name: "Ayarlar" }).click();
  await audit(page, "ayarlar", problems);
  await page.getByRole("button", { name: /Kart desenleri/ }).click();
  await audit(page, "kart desenleri", problems);
  await page.getByRole("button", { name: "Geri" }).click();
  await page.getByRole("button", { name: /Masa kuralları/ }).click();
  await audit(page, "masa kuralları", problems);
  await page.getByRole("button", { name: /Düzenle|Yeni profil|Klasik King/ }).first().click();
  await audit(page, "kural düzenleyici", problems);
  await page.goto("/");

  await openKing(page);
  await page.getByRole("button", { name: "Eğitici mod" }).click();
  await audit(page, "eğitici mod", problems);
  await page.goto("/");

  await openKing(page);
  await page.getByRole("button", { name: "Kurallar" }).click();
  await audit(page, "kural turu", problems);
  await page.getByRole("button", { name: /Kupa Almaz/ }).first().click();
  await audit(page, "ders", problems);
  await page.getByRole("button", { name: "Geri" }).click();
  await page.getByRole("button", { name: /Bulmacalar/ }).click();
  await audit(page, "bulmacalar", problems);
  await page.locator("main ul button").first().click();
  await audit(page, "bulmaca", problems);
  await page.goto("/");

  await openKing(page);
  await page.getByRole("button", { name: "İstatistik" }).click();
  await audit(page, "istatistik (boş)", problems);

  // Kayıtlı sonuçlarla istatistik ekranı.
  await page.evaluate(() => {
    const game = (id: string, place: number, score: number) => ({
      id,
      endedAt: Date.now(),
      levels: ["easy", "hard", "medium"],
      selectionMode: "secmeli",
      coached: place === 1,
      score,
      place,
      won: place === 1,
      kingBy: null,
      hands: [
        { contract: "kupa", mine: true, score: -60 },
        { contract: "koz", mine: false, score: 200 },
      ],
    });
    localStorage.setItem("king.stats", JSON.stringify({ version: 1, games: [game("a", 1, 400), game("b", 3, -250)] }));
  });
  await page.goto("/");
  await openKing(page);
  await page.getByRole("button", { name: "İstatistik" }).click();
  await audit(page, "istatistik", problems);
  await page.getByRole("button", { name: "İstatistiği sıfırla" }).click();
  await audit(page, "istatistik sıfırla onayı", problems);

  expect(problems, report(problems)).toEqual([]);
});

test("yeni oyun ve masa", async ({ page }) => {
  const problems: Problem[] = [];
  await page.goto("/");
  await openKing(page);
  await page.getByRole("button", { name: "Masa ayarları" }).click();
  await audit(page, "yeni oyun", problems);
  await page.getByRole("button", { name: "Oyunu başlat" }).click();
  await expect(page.getByRole("group", { name: "Elin" })).toBeVisible();
  await audit(page, "masa", problems);
  await page.getByRole("button", { name: "Menü" }).click();
  await audit(page, "masa menüsü", problems);
  await page.getByRole("button", { name: /Ana menüye dön/ }).click();
  await audit(page, "ana ekran (yarım oyun)", problems);
  await openKing(page);
  await audit(page, "King sayfası (yarım oyun)", problems);
  expect(problems, report(problems)).toEqual([]);
});

test("hesaplayıcı", async ({ page }) => {
  const problems: Problem[] = [];
  await page.goto("/");
  await openKing(page);
  await page.getByRole("button", { name: "Hesap tut" }).click();
  await audit(page, "hesap listesi", problems);
  await page.getByRole("button", { name: "Yeni hesap" }).click();
  await audit(page, "hesap kurulumu", problems);
  for (const [i, name] of ["Ali", "Burak", "Ceren", "Deniz"].entries()) {
    await page.getByRole("textbox", { name: `${i + 1}. oyuncu` }).fill(name);
  }
  await page.getByRole("button", { name: "Hesaba başla" }).click();
  await page.getByRole("radiogroup", { name: "Ne oynandı?" }).getByRole("radio", { name: /^Kız/ }).click();
  await audit(page, "hesap el girişi", problems);
  expect(problems, report(problems)).toEqual([]);
});

test("arkadaşlarla oyna: giriş, lobi, çevrimiçi masa", async ({ page }) => {
  const problems: Problem[] = [];
  await page.goto("/");
  // Lobiye bağlanınca ana menüde çevrimiçi sayısı görünür.
  await expect(page.getByRole("button", { name: /çevrimiçi: oyuncu listesini aç/ })).toBeVisible();
  await audit(page, "ana menü (çevrimiçi)", problems);
  await page.getByRole("button", { name: "Davetler" }).click();
  await expect(page.getByText("Bekleyen davet yok.")).toBeVisible();
  await audit(page, "davet kutusu", problems);
  await page.getByRole("button", { name: "Kapat" }).last().click();
  await openKing(page);
  await page.getByRole("button", { name: "Arkadaşlarla oyna" }).click();
  await audit(page, "çevrimiçi giriş", problems);
  await page.getByRole("button", { name: "Oda kur" }).click();
  await audit(page, "çevrimiçi giriş (ad eksik)", problems);
  await page.getByLabel("Takma adın").fill("Ayla");
  await page.getByRole("button", { name: "Oda kur" }).click();
  await expect(page.getByRole("heading", { name: /^Oda \d{3} \d{3}$/ })).toBeVisible();
  await audit(page, "lobi", problems);
  await page.getByRole("button", { name: "Çevrimiçi oyuncuları çağır" }).click();
  await expect(page.getByRole("heading", { name: "Çevrimiçi oyuncular" })).toBeVisible();
  await audit(page, "çevrimiçi oyuncular", problems);
  await page.getByRole("button", { name: "Kapat" }).last().click();
  await page.getByRole("button", { name: "Odadan çık" }).click();
  await audit(page, "lobi çıkış onayı", problems);
  await page.getByRole("button", { name: "Vazgeç" }).click();
  await page.getByRole("button", { name: /Oyunu başlat/ }).click();
  await expect(page.getByRole("group", { name: "Elin" })).toBeVisible();
  await audit(page, "çevrimiçi masa", problems);
  await page.getByRole("button", { name: "Menü" }).click();
  await audit(page, "çevrimiçi masa menüsü", problems);
  expect(problems, report(problems)).toEqual([]);
});
