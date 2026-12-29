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
  /** Menüde görünmeyen oyun (catalog.ts → `passive`): tarayıcı testi ve vitrini de atlanır. */
  readonly passive?: true;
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

const ALL: readonly Game[] = [
  {
    name: "Okey",
    section: "Taş oyunları",
    async step(page) {
      if (await tap(page, /^(Eli bitir|Bitir)$/)) return;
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
      if (await tap(page, /^Aç \d|^Yere indir$/)) return;
      if (await tap(page, "Eli bitir")) return;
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
    section: "Tahta oyunları",
    slow: true,
    async step(page) {
      if (await tap(page, "Evet, oyunu bitir")) return;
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
    section: "Tahta oyunları",
    slow: true,
    async step(page) {
      if (await tap(page, /^Kabul et/)) return;
      if (await tap(page, "Evet, oyunu bitir")) return;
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
    passive: true,
    section: "Tahta oyunları",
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
    name: "Gömmeli Batak",
    section: "Kart oyunları",
    slow: true,
    async step(page) {
      if (await tap(page, /^\d+ de$/)) return;
      if (await tap(page, /olsun$/)) return;
      if (await tap(page, "Yerdeki 4 kartı al")) return;
      // Gömme: kartlar tek dokunuşla seçilir, dört olunca "İndir" etkinleşir.
      if (await tap(page, /^İndir/)) return;
      if (await page.getByRole("button", { name: /^(İndir|Yere indirmek)/ }).isVisible()) {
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
      await tap(page, "Tek de");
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
      if (await tap(page, /^(Eli bitir|Bitir)$/)) return;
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
  {
    name: "Dama",
    section: "Tahta oyunları",
    step: (page) => playSquares(page, "Dama tahtası"),
  },
  {
    name: "Satranç",
    section: "Tahta oyunları",
    step: (page) => playSquares(page, "Satranç tahtası"),
  },
  {
    name: "Domino",
    section: "Taş oyunları",
    async step(page) {
      if (await tap(page, "Taş çek")) return;
      if (await tap(page, "Pas geç")) return;
      if (await tap(page, /^Sağa koy/)) return;
      if (await tap(page, /^(Koy|Eli bitir)$/)) return;
      await tap(page, /, uyuyor$/);
    },
  },
  {
    name: "Kastet",
    section: "Taş oyunları",
    slow: true,
    async step(page) {
      if (await tap(page, /^(Onayla|Eli bitir)$/)) return;
      // Bilgisayara karşı ipucu, konacak taş varsa yere dizer.
      const turn = turns.get(page) ?? 0;
      turns.set(page, turn + 1);
      if (turn % 2 === 0 && (await tap(page, "İpucu"))) return;
      if (await tap(page, "Taş çek")) return;
      await tap(page, "Pas geç");
    },
  },
  {
    name: "Kelime Dizmece",
    section: "Kelime oyunları",
    slow: true,
    async step(page) {
      if (await tap(page, /^Oyna: /)) return;
      if (await tap(page, "Pas geç")) return;
      if ((await tap(page, "İpucu")) && (await page.getByRole("button", { name: /^Oyna: / }).isVisible())) return;
      // Çevrimiçinde ipucu yok, ünlüsüz elde de yazılacak kelime yok: harf değiştirme panelinden pas geçilir.
      if (await tap(page, "Değiştir")) await tap(page, "Pas geç");
    },
  },
  {
    name: "Kelime Yarışı",
    section: "Kelime oyunları",
    slow: true,
    async step(page) {
      if (await tap(page, /^(Sıradaki kelime|Sonuçlar)$/)) return;
      const turn = (turns.get(page) ?? 0) + 1;
      turns.set(page, turn);
      if (turn % 4 === 0) return tap(page, "Pas");
      try {
        await page.getByRole("group", { name: "Karışık harfler" }).locator("button:enabled").first().click({ timeout: 300 });
      } catch {
        return;
      }
    },
  },
  {
    name: "Word Race",
    section: "Kelime oyunları",
    slow: true,
    async step(page) {
      if (await tap(page, /^(Sıradaki kelime|Sonuçlar)$/)) return;
      const turn = (turns.get(page) ?? 0) + 1;
      turns.set(page, turn);
      if (turn % 4 === 0) return tap(page, "Pas");
      try {
        await page.getByRole("group", { name: "Karışık harfler" }).locator("button:enabled").first().click({ timeout: 300 });
      } catch {
        return;
      }
    },
  },
];
export const GAMES = ALL.filter((game) => !game.passive);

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

/** Sayfa başına hamle sayısı: uzun oyunlar (satranç, dama) testte pes edilerek biter. */
const turns = new WeakMap<Page, number>();
const RESIGN_AFTER = 10;

/** Dama ve satranç: bir taş seçilir, gidebileceği bir kareye oynanır; on hamleden sonra pes edilir. */
async function playSquares(page: Page, label: string): Promise<void> {
  if (await tap(page, "Pes ediyorum, eminim")) return;
  const turn = turns.get(page) ?? 0;
  if (turn >= RESIGN_AFTER) {
    await tap(page, "Pes et");
    return;
  }
  // Sıra bende değilken "Pes et" kapalı.
  const resign = page.getByRole("button", { name: "Pes et", exact: true });
  if (!(await resign.isVisible()) || !(await resign.isEnabled({ timeout: 500 }).catch(() => false))) return;
  const board = page.getByRole("group", { name: label });
  const target = board.getByRole("button", { name: /buraya gidebilir/ }).first();
  try {
    const mine = board.getByRole("button", { name: /: senin/ });
    const count = await mine.count();
    for (let i = 0; i < count; i++) {
      await mine.nth((turn * 5 + i) % count).click({ timeout: 1000 });
      if (await target.isVisible()) break;
    }
    await target.click({ timeout: 1000 });
    turns.set(page, turn + 1);
  } catch {
    return;
  }
}

export const table = (page: Page) => page.getByTestId("module-table");

export async function openGame(page: Page, game: Pick<Game, "name" | "section">): Promise<void> {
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

/** Tepki düğmelerini örten öğe (yoksa null): düğme görünür ama dokunuşu başka bir öğe yutuyorsa yakalar. Pencere açıkken bakılmaz. */
export function reactionsCovered(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    if (document.querySelector('[role="dialog"]')) return null;
    for (const button of document.querySelectorAll('[data-testid="reaction-buttons"] button')) {
      const r = button.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!button.contains(hit)) return `${button.getAttribute("aria-label")} ← ${hit?.tagName}.${hit?.getAttribute("class")}`;
    }
    return null;
  });
}

/** Kesilen tepki düğmesi (yoksa null): düğmenin bir kısmı ekranın ya da taşanı gizleyen kutusunun dışında kalıyorsa. */
export function reactionsClipped(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    if (document.querySelector('[role="dialog"]')) return null;
    for (const button of document.querySelectorAll('[data-testid="reaction-buttons"] button')) {
      const r = button.getBoundingClientRect();
      if (r.width === 0) continue;
      let [top, bottom] = [0, innerHeight];
      for (let el = button.parentElement; el; el = el.parentElement) {
        if (getComputedStyle(el).overflowY === "visible") continue;
        const box = el.getBoundingClientRect();
        [top, bottom] = [Math.max(top, box.top), Math.min(bottom, box.bottom)];
      }
      if (r.top < top - 1 || r.bottom > bottom + 1) return `${button.getAttribute("aria-label")}: ${Math.round(r.top)}-${Math.round(r.bottom)}, görünen ${Math.round(top)}-${Math.round(bottom)}`;
    }
    return null;
  });
}

/** Kesilen kendi kutum (yoksa null): plakam ya da puan hapım durum satırının dışına taşıyorsa. */
export function plateClipped(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    if (document.querySelector('[role="dialog"]')) return null;
    for (const plate of document.querySelectorAll("[data-seat]")) {
      const box = plate.parentElement!;
      if (getComputedStyle(box).overflowY === "visible") continue;
      const [r, b] = [plate.getBoundingClientRect(), box.getBoundingClientRect()];
      if (r.top < b.top - 1 || r.bottom > b.bottom + 1) return `kutum: ${Math.round(r.top)}-${Math.round(r.bottom)}, görünen ${Math.round(b.top)}-${Math.round(b.bottom)}`;
    }
    return null;
  });
}
