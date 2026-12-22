import { expect, type Locator, type Page } from "@playwright/test";

/**
 * King dışındaki oyunlar: menüdeki yeri ve sırası insandayken bir hamle yapan `step`.
 * `tables.spec.ts` (sınamalar) ve `vitrin/vitrin.spec.ts` (ekran görüntüleri) ortak kullanır.
 * Yeni oyun `GAMES`'e bir satır ve bir `step` ekler.
 */
export interface Game {
  readonly name: string;
  readonly section: string;
  /** Sıra oyuncudaysa bir hamle yapar. */
  step(page: Page): Promise<unknown>;
  /** Bir el uzun sürüyor (tavlada bütün pullar toplanır): testlere daha çok süre. */
  readonly slow?: boolean;
}

/** Görünür ve etkinse dokunur; tam o anda değiştiyse sonraki turda yeniden denenir. */
export async function tap(page: Page, name: string | RegExp): Promise<boolean> {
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

export const GAMES: readonly Game[] = [
  {
    name: "Okey",
    section: "Taş oyunları",
    async step(page) {
      if (await tap(page, "Bitir")) return;
      if (await tap(page, "Taş çek")) return;
      // Taş seçili kaldıysa (önceki "At" dokunuşu sıra değişirken boşa gittiyse) yalnız atılır.
      if (await page.getByText("Şimdi At düğmesine dokun").first().isVisible()) {
        await tap(page, "At");
        return;
      }
      if (!(await page.getByText("Atacağın taşa dokun").first().isVisible())) return;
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
      if (await page.getByText("Şimdi At düğmesine dokun").first().isVisible()) {
        await tap(page, "At");
        await tap(page, "Yine de at");
        return;
      }
      if (!(await page.getByText("Atacağın taşa dokun").first().isVisible())) return;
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
      // Zar atılınca pulları oyuncu oynar: "N. haneden aç / topla".
      if (await tap(page, /^\d\. haneden (aç|topla)$/)) return;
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
  {
    name: "Perişan",
    section: "Taş oyunları",
    async step(page) {
      if (await tap(page, /^Gösterge: eşini göster/)) return;
      if (await tap(page, "Bitir")) return;
      if (await tap(page, "Taş çek")) return;
      if (await page.getByText("Şimdi At düğmesine dokun").first().isVisible()) {
        await tap(page, "At");
        return;
      }
      if (!(await page.getByText("Atacağın taşa dokun").first().isVisible())) return;
      try {
        await page.getByRole("group", { name: "Istakan" }).getByRole("button").last().click({ timeout: 1000 });
      } catch {
        return;
      }
      await tap(page, "At");
    },
  },
];

/** Elden oynanabilen ilk kartı seçip ikinci dokunuşla oynar. Oynadıysa true. */
export async function playCard(page: Page): Promise<boolean> {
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
export async function visiblePoint(locator: Locator): Promise<{ x: number; y: number } | null> {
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

export const table = (page: Page) => page.getByTestId("module-table");

export async function openGame(page: Page, game: Game): Promise<void> {
  await page.getByRole("button", { name: game.section }).click();
  await page.getByRole("button", { name: new RegExp(`^${game.name}`) }).click();
  await expect(page.getByRole("heading", { name: game.name, level: 1 })).toBeVisible();
}

/** Özet görünene kadar oynar (el ya da oyun sonu). */
export async function playRound(pages: readonly Page[], game: Game): Promise<void> {
  for (let i = 0; i < 2000; i++) {
    const done = await Promise.all(pages.map((p) => p.getByRole("dialog").isVisible()));
    if (done.every(Boolean)) return;
    for (const page of pages) await game.step(page);
    await pages[0]!.waitForTimeout(15);
  }
  throw new Error(`${game.name}: el bitmedi`);
}
