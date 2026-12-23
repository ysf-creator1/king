/**
 * Dama yapay zekâsı: alfa-beta arama, alışlar bitene dek uzatılır. Güç düğüm sayısıyla sınırlı
 * (süreyle değil): aynı konumda her cihazda aynı hamle çıkar.
 * - Kolay: 2 hamle ileri bakar, üçte bir rastgele oynar.
 * - Orta: 4 hamle ileri bakar (en çok 8 bin düğüm).
 * - Zor: 60 bin düğüme kadar derinleşir.
 */
import { pickRandom, type Level } from "../core.js";
import { damaCount, damaSteps, playDama, damaSideOf, type DamaCells, type DamaMove, type DamaStep, type DamaView, type DamaSide } from "./view.js";

const WIN = 100_000;
const MAN = 100;
const KING = 420;

/** Konumun değeri, `side` gözünden. */
function evaluate(board: DamaCells, side: DamaSide): number {
  let score = 0;
  let men = 0;
  for (let at = 0; at < 64; at++) {
    const p = board[at]!;
    if (p === 0) continue;
    const own = p > 0 ? 1 : -1;
    if (p === 2 || p === -2) {
      score += own * KING;
      continue;
    }
    men++;
    const row = at >> 3;
    const ahead = own === 1 ? 7 - row : row;
    const col = at & 7;
    // İlerlemek ve ortayı tutmak; yan yana duran taş arkadan ve yandan alınamaz.
    let v = MAN + ahead * ahead * 0.9 + (col > 1 && col < 6 ? 3 : 0);
    if (col < 7 && board[at + 1] === p) v += 4;
    if (row < 7 && board[at + 8] === p) v += 3;
    score += own * v;
  }
  // Öndeyken taş değişmek iyidir.
  score *= 1 + (32 - Math.min(32, men)) * 0.004;
  return score * side;
}

interface Search {
  nodes: number;
  readonly limit: number;
}

class OutOfNodes extends Error {}

function after(board: Int8Array, step: DamaStep): Int8Array {
  const next = board.slice();
  playDama(next, step);
  return next;
}

function search(s: Search, board: Int8Array, side: DamaSide, depth: number, alpha: number, beta: number, ply: number): number {
  if (++s.nodes > s.limit) throw new OutOfNodes();
  const steps = damaSteps(board, side);
  if (steps.length === 0) return -WIN + ply;
  const forced = steps[0]!.taken.length > 0;
  if (depth <= 0 && !forced) return evaluate(board, side);
  if (ply > 40) return evaluate(board, side);
  let best = -Infinity;
  // Tek hamle zorunluysa derinlik harcanmaz.
  const next = forced && (depth <= 0 || steps.length === 1) ? depth : depth - 1;
  for (const step of order(board, steps, side)) {
    const v = -search(s, after(board, step), (side * -1) as DamaSide, next, -beta, -alpha, ply + 1);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

/** Önce dama olan, sonra ileri giden hamleler (budama erken olsun). */
function order(board: DamaCells, steps: DamaStep[], side: DamaSide): DamaStep[] {
  if (steps.length < 3) return steps;
  const rank = (step: DamaStep) => {
    const to = step.path.at(-1)! >> 3;
    const man = board[step.path[0]!] === side;
    return (man && to === (side === 1 ? 0 : 7) ? 100 : 0) + (man ? (side === 1 ? 7 - to : to) : 0);
  };
  return steps.map((step) => ({ step, r: rank(step) })).sort((a, b) => b.r - a.r).map((x) => x.step);
}

/** Her kök hamlenin değeri; düğüm sınırı dolunca son tamamlanan derinlik kalır. */
function rank(board: Int8Array, side: DamaSide, steps: readonly DamaStep[], maxDepth: number, limit: number): { step: DamaStep; v: number }[] {
  let ranked = steps.map((step) => ({ step, v: 0 }));
  const s: Search = { nodes: 0, limit };
  for (let depth = 1; depth <= maxDepth; depth++) {
    try {
      const next: { step: DamaStep; v: number }[] = [];
      let alpha = -Infinity;
      for (const { step } of ranked) {
        // Pencere biraz geniş: birbirine yakın hamleler arasında rastgele seçilebilsin.
        const v = -search(s, after(board, step), (side * -1) as DamaSide, depth - 1, -Infinity, alpha === -Infinity ? Infinity : -(alpha - 12), 1);
        next.push({ step, v });
        alpha = Math.max(alpha, v);
      }
      ranked = next.sort((a, b) => b.v - a.v);
    } catch (error) {
      if (error instanceof OutOfNodes) break;
      throw error;
    }
    if (Math.abs(ranked[0]!.v) > WIN - 100) break;
  }
  return ranked;
}

export function decideDama(view: DamaView, level: Level, random: () => number): DamaMove {
  const side = damaSideOf(view, view.me);
  const board = Int8Array.from(view.board);
  const steps = damaSteps(view.board, side);
  const go = (step: DamaStep): DamaMove => ({ type: "move", path: step.path });
  if (steps.length === 1) return go(steps[0]!);
  if (level === "easy" && random() < 0.33) return go(pickRandom(steps, random));
  const ranked = level === "hard" ? rank(board, side, steps, 24, 60_000) : rank(board, side, steps, level === "medium" ? 4 : 2, 8_000);
  const top = ranked[0]!.v;
  const { men, kings } = damaCount(view.board, side);
  // Son oyunda ince farklar önemli; başta çeşit olsun.
  const slack = men + kings < 6 ? 1 : level === "hard" ? 4 : 10;
  return go(pickRandom(ranked.filter((r) => r.v >= top - slack), random).step);
}
