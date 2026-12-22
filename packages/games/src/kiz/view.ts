/**
 * Kız tavlası: Anadolu'da oynanan basit zar oyunu (docs/kurallar/kiz-tavlasi.md).
 * Pullar evde üst üste (kapalı) başlar; zarın sayısındaki haneden bir pul açılır, hepsi açılınca
 * aynı yolla toplanır. Oyuncu zarı atar, sonra pulları kendisi oynar (zarın haneye dokunur).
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

/** Zar at; sonra her zar için `play` (çiftte tek `play` o hanenin hepsini oynar). */
export type KizMove = { readonly type: "roll" } | { readonly type: "play"; readonly die: number };

export interface KizView extends BaseView<KizRules> {
  readonly homes: readonly KizHome[];
  /** Son atılan zar ve atan. */
  readonly lastRoll: { readonly seat: number; readonly dice: readonly number[] } | null;
  /** Sıradaki oyuncunun oynanmamış zarları (zar atılmadıysa boş). */
  readonly left: readonly number[];
  /** Şimdi oynanabilen zarlar: dokunulabilir haneler. */
  readonly playable: readonly number[];
}

/** Başlangıç: 1–3. hanelerde ikişer, 4–6. hanelerde üçer kapalı pul. */
export function startHome(): KizHome {
  return { closed: [0, 2, 2, 2, 3, 3, 3], open: [0, 0, 0, 0, 0, 0, 0], off: 0 };
}

const total = (a: readonly number[]) => a.reduce((x, y) => x + y, 0);

/** Zar o haneden pul oynatabilir mi: kapalı pul varken açar, hepsi açıkken toplar. */
export function canUse(home: KizHome, die: number): boolean {
  return total(home.closed) > 0 ? home.closed[die]! > 0 : home.open[die]! > 0;
}

/** Tek zarı uygular: önce açılır, hepsi açılınca toplanır. Çiftte o hanenin hepsi. */
export function applyDie(home: KizHome, die: number, double: boolean): KizHome {
  const closed = [...home.closed];
  const open = [...home.open];
  let off = home.off;
  if (total(closed) > 0) {
    const n = double ? closed[die]! : Math.min(1, closed[die]!);
    closed[die]! -= n;
    open[die]! += n;
  } else {
    const n = double ? open[die]! : Math.min(1, open[die]!);
    open[die]! -= n;
    off += n;
  }
  return { closed, open, off };
}

/** Bir atışın oynanacak zarları: çift tek kez sayılır. */
export const diceToPlay = (dice: readonly number[]): number[] => (dice.length === 2 && dice[0] === dice[1] ? [dice[0]!] : [...dice]);

/** Bütün atışı sırayla uygular (zar boşa giderse bir şey olmaz). */
export function applyRoll(home: KizHome, dice: readonly number[]): KizHome {
  const double = dice.length === 2 && dice[0] === dice[1];
  return diceToPlay(dice).reduce((h, die) => applyDie(h, die, double), home);
}

export const isClosed = (home: KizHome): boolean => total(home.closed) > 0;

export function parseKizMove(raw: unknown): KizMove | null {
  if (!isRecord(raw)) return null;
  if (raw.type === "roll") return { type: "roll" };
  if (raw.type === "play" && typeof raw.die === "number" && Number.isInteger(raw.die) && raw.die >= 1 && raw.die <= 6) return { type: "play", die: raw.die };
  return null;
}
