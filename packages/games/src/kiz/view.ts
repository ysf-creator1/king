/**
 * Kız tavlası: Anadolu'da oynanan basit zar oyunu (docs/kurallar/kiz-tavlasi.md).
 * Pullar evde üst üste (kapalı) başlar; zarın sayısındaki haneden bir pul açılır, hepsi açılınca
 * aynı yolla toplanır. Seçim yoktur: oyuncu yalnız zar atar.
 */
import { isRecord, type BaseView, type RuleField } from "../core.js";

export interface KizRules {
  readonly matchTo: number;
  /** Rakip hiç pul toplamadan bitirene 2 sayı. */
  readonly mars: boolean;
}

export const KIZ_FIELDS: readonly RuleField<KizRules>[] = [
  { key: "matchTo", kind: "choice", options: [1, 3, 5], fallback: 3 },
  { key: "mars", kind: "toggle", fallback: true },
];

export const KIZ_CHECKERS = 15;

/** Bir oyuncunun evi: `closed[i]`, `open[i]` i. hanedeki (1–6) kapalı ve açık pullar; 0 kullanılmaz. */
export interface KizHome {
  readonly closed: readonly number[];
  readonly open: readonly number[];
  readonly off: number;
}

export type KizMove = { readonly type: "roll" };

export interface KizView extends BaseView<KizRules> {
  readonly homes: readonly KizHome[];
  /** Son atılan zar ve atan. */
  readonly lastRoll: { readonly seat: number; readonly dice: readonly number[] } | null;
}

/** Başlangıç: 1–3. hanelerde ikişer, 4–6. hanelerde üçer kapalı pul. */
export function startHome(): KizHome {
  return { closed: [0, 2, 2, 2, 3, 3, 3], open: [0, 0, 0, 0, 0, 0, 0], off: 0 };
}

const total = (a: readonly number[]) => a.reduce((x, y) => x + y, 0);

/** Zarı uygular: önce açılır, hepsi açılınca toplanır. Çiftte o hanenin hepsi açılır ya da toplanır. */
export function applyRoll(home: KizHome, dice: readonly number[]): KizHome {
  const closed = [...home.closed];
  const open = [...home.open];
  let off = home.off;
  const double = dice.length === 2 && dice[0] === dice[1];
  for (const die of double ? [dice[0]!] : dice) {
    if (total(closed) > 0) {
      const n = double ? closed[die]! : Math.min(1, closed[die]!);
      closed[die]! -= n;
      open[die]! += n;
    } else {
      const n = double ? open[die]! : Math.min(1, open[die]!);
      open[die]! -= n;
      off += n;
    }
  }
  return { closed, open, off };
}

export const isClosed = (home: KizHome): boolean => total(home.closed) > 0;

export function parseKizMove(raw: unknown): KizMove | null {
  return isRecord(raw) && raw.type === "roll" ? { type: "roll" } : null;
}
