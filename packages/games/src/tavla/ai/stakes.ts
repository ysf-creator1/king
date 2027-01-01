/**
 * Maçın durumu → bir sonucun değeri. Tavla botu pul ya da yol değil, MAÇI kazanma ihtimalini büyütür:
 * maça bir sayı kala mars kovalamaz, 4-0 gerideyken marsa oynar.
 */
import type { TavlaRules, TavlaView, TurnuvaRules } from "../view.js";
import { LOSE_MARS, LOSE_TRIPLE, WIN, WIN_MARS, WIN_TRIPLE } from "./net.js";

/** Küpsüz maçta oyunların bu kadarı marsla biter (ağın kendi kendine oyunlarında ölçüldü). */
const MARS_RATE = 0.27;

const memo = new Map<number, number>();

/** Küpsüz maç: `a` sayı isteyenin, `b` sayı isteyene karşı maçı alma ihtimali (eşit güçte). */
function plainMatch(a: number, b: number, mars: boolean): number {
  if (a <= 0) return 1;
  if (b <= 0) return 0;
  const key = (a * 64 + b) * 2 + (mars ? 1 : 0);
  const known = memo.get(key);
  if (known !== undefined) return known;
  const g = mars ? MARS_RATE : 0;
  const p = 0.5 * ((1 - g) * plainMatch(a - 1, b, mars) + g * plainMatch(a - 2, b, mars) + (1 - g) * plainMatch(a, b - 1, mars) + g * plainMatch(a, b - 2, mars));
  memo.set(key, p);
  return p;
}

/** Küplü maç: Janowski'nin yaklaşık maç tablosu. */
function cubeMatch(a: number, b: number): number {
  if (a <= 0) return 1;
  if (b <= 0) return 0;
  return 0.5 + (0.85 * (b - a)) / (Math.max(a, b) + 6);
}

/**
 * Bir oyunun olası sonuçlarının değeri, benim gözümden. Ölçek: küpün bugünkü değeriyle tek oyun kazanmak +1, kaybetmek −1.
 */
export class Stakes {
  /** `won[k]` / `lost[k]`: k+1 kat (tek, mars, üçlü mars). */
  readonly won: readonly number[];
  readonly lost: readonly number[];

  constructor(
    need: number,
    theirNeed: number,
    cube: number,
    /** Oyunun küpün kaç katıyla biteceği sayılsın (katlama kararı için 2). */
    factor: number,
    rules: Partial<TavlaRules & TurnuvaRules>,
    usesCube: boolean,
  ) {
    const match = (a: number, b: number) => (usesCube ? cubeMatch(a, b) : plainMatch(a, b, rules.mars !== false));
    const most = usesCube ? (rules.backgammon ? 3 : 2) : rules.mars === false ? 1 : 2;
    const top = match(need - cube, theirNeed);
    const bottom = match(need, theirNeed - cube);
    const scale = (p: number) => (2 * p - top - bottom) / (top - bottom);
    this.won = [1, 2, 3].map((k) => scale(match(need - Math.min(k, most) * cube * factor, theirNeed)));
    this.lost = [1, 2, 3].map((k) => scale(match(need, theirNeed - Math.min(k, most) * cube * factor)));
  }

  /** İhtimaller bana göreyse (zarı ben atacaksam) oyunun değeri. */
  mine(p: Float32Array): number {
    const { won, lost } = this;
    return (
      p[WIN]! * won[0]! +
      p[WIN_MARS]! * (won[1]! - won[0]!) +
      p[WIN_TRIPLE]! * (won[2]! - won[1]!) +
      (1 - p[WIN]!) * lost[0]! +
      p[LOSE_MARS]! * (lost[1]! - lost[0]!) +
      p[LOSE_TRIPLE]! * (lost[2]! - lost[1]!)
    );
  }

  /** İhtimaller karşıya göreyse (zarı o atacaksa) oyunun bana değeri. */
  afterMove(p: Float32Array): number {
    const { won, lost } = this;
    return (
      p[WIN]! * lost[0]! +
      p[WIN_MARS]! * (lost[1]! - lost[0]!) +
      p[WIN_TRIPLE]! * (lost[2]! - lost[1]!) +
      (1 - p[WIN]!) * won[0]! +
      p[LOSE_MARS]! * (won[1]! - won[0]!) +
      p[LOSE_TRIPLE]! * (won[2]! - won[1]!)
    );
  }
}

/** `seat` oyuncusunun gözünden. */
export function stakesOf(view: TavlaView<{ readonly matchTo: number }>, seat: number, factor = 1): Stakes {
  const need = view.rules.matchTo - view.scores[seat]!;
  const theirNeed = view.rules.matchTo - view.scores[1 - seat]!;
  return new Stakes(need, theirNeed, view.cube?.value ?? 1, factor, view.rules as Partial<TavlaRules & TurnuvaRules>, view.cube !== null);
}
