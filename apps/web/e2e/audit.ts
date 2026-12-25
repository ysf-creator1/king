import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

/**
 * Erişilebilirlik denetimi (SPEC §8): her ekranda
 *  - axe-core WCAG 2.1 A/AA kuralları (kontrast, etiketler, roller, başlıklar),
 *  - dokunma alanları ≥ 44 × 44 px. Etkin alan: öğenin kutusu, içinde durduğu <label>
 *    (dokununca odaklanır) ve mutlak konumlu ::before/::after ile genişletilmiş alan.
 *    Yelpazedeki kartlar üst üste bindiği, tahta kareleri ve Kastet'in yerdeki taşları yan yana dizildiği
 *    için ölçülmez (`data-fan`): orada taş yanlış seçilirse yeniden seçilir, hamle ikinci dokunuş ister.
 *    Dayı'nın çarpısı (`data-small`) bilerek dar: geniş alanı kafanın ya da taşların üstüne taşardı; yanlış
 *    dokunuş "Geri gel" ile geri alınır.
 */
const MIN_TARGET = 44;

export interface Problem {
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
      if (el.closest("[data-fan], [data-small]")) continue;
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

export async function audit(page: Page, screen: string, problems: Problem[]): Promise<void> {
  // Geçiş animasyonları bitsin (kontrast ölçümü yarı saydam ara durumda yanılır).
  await page.waitForTimeout(400);
  const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  for (const v of result.violations) {
    for (const node of v.nodes) problems.push({ screen, kind: v.id, detail: `${node.target.join(" ")} :: ${node.failureSummary?.split("\n").slice(1).join(" ").trim()}` });
  }
  for (const t of await smallTargets(page)) problems.push({ screen, kind: "target-size-44", detail: t });
}

export function report(problems: Problem[]): string {
  return problems.map((p) => `[${p.screen}] ${p.kind}: ${p.detail}`).join("\n");
}
