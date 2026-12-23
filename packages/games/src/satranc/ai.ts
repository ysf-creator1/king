/**
 * Satranç yapay zekâsı: alfa-beta (negamax), sakinleşme araması, yinelemeli derinleşme, hatırlanan konumlar.
 * Güç düğüm sayısıyla sınırlı: aynı konumda her cihazda aynı hamle çıkar.
 * - Kolay: 1 hamle ileri bakar, sık sık en iyi olmayanı seçer (taşını bedava bırakabilir).
 * - Orta: 2–3 hamle ileri bakar (12 bin düğüm), ara sıra ikinci iyiyi oynar.
 * - Zor: 160 bin düğüm (≈ 5–7 yarım hamle), hatasız.
 */
import { pickRandom, type Level } from "../core.js";
import {
  BISHOP,
  KING,
  KNIGHT,
  PAWN,
  QUEEN,
  ROOK,
  afterChess,
  chessKey,
  chessSideOf,
  inCheck,
  legalChess,
  playChess,
  positionOf,
  pseudoMoves,
  type ChessMove,
  type ChessPosition,
  type ChessSide,
  type SatrancMove,
  type SatrancView,
} from "./view.js";

const MATE = 100_000;
const VALUE = [0, 100, 320, 335, 500, 950, 0];

// Kare değerleri beyazın gözünden (a8 = 0); kısa kurallarla üretilir: ortaya yakınlık, ilerleme, şah güvenliği.
const center = (i: number) => 3.5 - Math.max(Math.abs((i & 7) - 3.5), Math.abs((i >> 3) - 3.5));
const tables = (end: boolean): Int16Array[] =>
  [0, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING].map((kind) =>
    Int16Array.from({ length: 64 }, (_, i) => {
      const row = 7 - (i >> 3);
      const col = i & 7;
      const c = center(i);
      switch (kind) {
        case PAWN: {
          if (row === 0 || row === 7) return 0;
          if (end) return row * row * 3 + 4;
          const mid = col === 3 || col === 4;
          return row * 3 + (row >= 5 ? 20 : 0) + (mid && row >= 3 ? 22 : mid && row === 1 ? -16 : 0) + ((col === 2 || col === 5) && row === 3 ? 8 : 0) + (row === 1 && (col < 2 || col > 5) ? 8 : 0);
        }
        case KNIGHT:
          return Math.round(c * 14 - 26 - (row === 0 ? 14 : 0));
        case BISHOP:
          return Math.round(c * 6 - 6 - (row === 0 ? 12 : 0) + (row === 1 && (col === 1 || col === 6) ? 12 : 0));
        case ROOK:
          return (row === 6 ? 18 : 0) + (row === 0 && (col === 3 || col === 4) ? 6 : 0);
        case QUEEN:
          return Math.round(c * 3 - (row === 0 ? 2 : 0));
        case KING:
          if (end) return Math.round(c * 14 - 28);
          return row === 0 ? (col === 6 || col === 2 ? 30 : col === 7 || col === 1 ? 20 : col === 4 ? 0 : -12) : -20 - row * 14;
        default:
          return 0;
      }
    }),
  );
const MIDDLE = tables(false);
const END = tables(true);

/** Konumun değeri, sıradaki tarafın gözünden. */
function evaluate(board: Int8Array, side: ChessSide): number {
  let middle = 0;
  let end = 0;
  let material = 0;
  let phase = 0;
  const pawns = [new Int8Array(10), new Int8Array(10)] as const;
  let bishopsW = 0;
  let bishopsB = 0;
  for (let i = 0; i < 64; i++) {
    const p = board[i]!;
    if (p === 0) continue;
    const kind = p > 0 ? p : -p;
    const at = p > 0 ? i : i ^ 56;
    const sign = p > 0 ? 1 : -1;
    material += sign * VALUE[kind]!;
    middle += sign * MIDDLE[kind]![at]!;
    end += sign * END[kind]![at]!;
    if (kind === PAWN) pawns[p > 0 ? 0 : 1][(i & 7) + 1]!++;
    else if (kind === KNIGHT || kind === BISHOP) phase += 1;
    else if (kind === ROOK) phase += 2;
    else if (kind === QUEEN) phase += 4;
    if (p === BISHOP) bishopsW++;
    else if (p === -BISHOP) bishopsB++;
  }
  // Piyon yapısı: üst üste ve yalnız piyon zayıf; kale açık sütunda güçlü.
  for (let c = 1; c <= 8; c++)
    for (const s of [0, 1] as const) {
      const n = pawns[s][c]!;
      if (n === 0) continue;
      const sign = s === 0 ? 1 : -1;
      if (n > 1) material -= sign * 12 * (n - 1);
      if (pawns[s][c - 1] === 0 && pawns[s][c + 1] === 0) material -= sign * 12;
    }
  for (let i = 0; i < 64; i++) {
    const p = board[i]!;
    if (p === ROOK && pawns[0][(i & 7) + 1] === 0) material += pawns[1][(i & 7) + 1] === 0 ? 18 : 10;
    else if (p === -ROOK && pawns[1][(i & 7) + 1] === 0) material -= pawns[0][(i & 7) + 1] === 0 ? 18 : 10;
  }
  if (bishopsW > 1) material += 28;
  if (bishopsB > 1) material -= 28;
  const t = Math.min(24, phase) / 24;
  let score = material + middle * t + end * (1 - t);
  // Kazanan oyun sonunda rakip şah kenara, şahlar yan yana: mat bulunabilsin.
  if (phase <= 8 && Math.abs(material) > 300) {
    const [wk, bk] = [board.indexOf(KING), board.indexOf(-KING)];
    const near = 14 - Math.abs((wk & 7) - (bk & 7)) - Math.abs((wk >> 3) - (bk >> 3));
    score += material > 0 ? near * 4 - center(bk) * 14 : -(near * 4 - center(wk) * 14);
  }
  return Math.round(score) * side + 8;
}

class OutOfNodes extends Error {}

interface Entry {
  readonly depth: number;
  readonly value: number;
  /** 0 kesin, 1 en az, 2 en çok. */
  readonly bound: 0 | 1 | 2;
  readonly move: number;
}

interface Search {
  nodes: number;
  readonly limit: number;
  readonly memo: Map<string, Entry>;
  /** Oyunda gelmiş konumlar: tekrarı berabere say. */
  readonly seen: ReadonlySet<string>;
  readonly killers: number[];
  readonly history: Int32Array;
}

const code = (m: ChessMove) => m.from * 64 + m.to + (m.promo ?? 0) * 4096;

const next = (p: ChessPosition, m: ChessMove): ChessPosition & { board: Int8Array } => {
  const board = (p.board as Int8Array).slice();
  const { castle, ep } = playChess(board, p, m);
  return { board, castle, ep, side: -p.side as ChessSide };
};

/** Tahtanın hızlı özeti (arama içi). */
function memoKey(p: ChessPosition): string {
  return String.fromCharCode(...Array.from({ length: 16 }, (_, k) => {
    const b = p.board;
    const i = k * 4;
    return (b[i]! + 6) * 4096 + (b[i + 1]! + 6) * 256 + (b[i + 2]! + 6) * 16 + b[i + 3]! + 6;
  }), p.castle * 128 + (p.ep + 1) + (p.side === 1 ? 4096 : 0));
}

function sorted(s: Search, p: ChessPosition, moves: ChessMove[], first: number, ply: number): ChessMove[] {
  const { board } = p;
  return moves
    .map((m) => {
      const c = code(m);
      const victim = Math.abs(board[m.to]!);
      const rank =
        c === first ? 1e9 : victim > 0 || m.promo === QUEEN ? 1e8 + (VALUE[victim]! + (m.promo === QUEEN ? 900 : 0)) * 16 - VALUE[Math.abs(board[m.from]!)]! : s.killers[ply] === c ? 1e7 : s.history[m.from * 64 + m.to]!;
      return { m, rank };
    })
    .sort((a, b) => b.rank - a.rank)
    .map((x) => x.m);
}

/** Alışlar bitene kadar arar: değer, taş değişiminin ortasında ölçülmesin. */
function quiet(s: Search, p: ChessPosition, alpha: number, beta: number, ply: number): number {
  if (++s.nodes > s.limit) throw new OutOfNodes();
  const stand = evaluate(p.board as Int8Array, p.side);
  if (stand >= beta) return stand;
  let best = stand;
  if (stand > alpha) alpha = stand;
  if (ply > 40) return stand;
  for (const m of sorted(s, p, pseudoMoves(p, true), -1, 63)) {
    if (stand + VALUE[Math.abs(p.board[m.to]!)]! + 200 < alpha && m.promo === undefined) continue;
    const q = next(p, m);
    if (inCheck(q.board, p.side)) continue;
    const v = -quiet(s, q, -beta, -alpha, ply + 1);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

function search(s: Search, p: ChessPosition, depth: number, alpha: number, beta: number, ply: number, canSkip: boolean): number {
  const check = inCheck(p.board, p.side);
  if (check) depth++;
  if (depth <= 0) return quiet(s, p, alpha, beta, ply);
  if (++s.nodes > s.limit) throw new OutOfNodes();
  const key = memoKey(p);
  if (s.seen.size > 0 && ply <= 4 && s.seen.has(chessKey(p))) return 0;
  const known = s.memo.get(key);
  if (known && known.depth >= depth && Math.abs(known.value) < MATE - 200) {
    if (known.bound === 0) return known.value;
    if (known.bound === 1 && known.value >= beta) return known.value;
    if (known.bound === 2 && known.value <= alpha) return known.value;
  }
  // Boş hamle: sırayı versem bile iyiyse bu dal zaten yeterli (yalnız taşlar varken).
  if (canSkip && !check && depth >= 3 && beta < MATE - 200) {
    let pieces = 0;
    for (let i = 0; i < 64; i++) if (p.board[i]! * p.side > PAWN && p.board[i] !== p.side * KING) pieces++;
    if (pieces > 1) {
      const v = -search(s, { ...p, ep: -1, side: -p.side as ChessSide }, depth - 3, -beta, -beta + 1, ply + 1, false);
      if (v >= beta) return v;
    }
  }
  const start = alpha;
  let best = -Infinity;
  let bestMove = -1;
  let played = 0;
  for (const m of sorted(s, p, pseudoMoves(p), known?.move ?? -1, ply)) {
    const q = next(p, m);
    if (inCheck(q.board, p.side)) continue;
    played++;
    const calm = p.board[m.to] === 0 && m.promo === undefined;
    let v: number;
    if (played === 1) v = -search(s, q, depth - 1, -beta, -alpha, ply + 1, true);
    else {
      // Sonraki hamleler dar pencereyle; sakin ve geride kalanlar bir eksik derinlikle denenir.
      const less = calm && !check && depth >= 3 && played > 4 ? 1 : 0;
      v = -search(s, q, depth - 1 - less, -alpha - 1, -alpha, ply + 1, true);
      if (v > alpha && (less > 0 || v < beta)) v = -search(s, q, depth - 1, -beta, -alpha, ply + 1, true);
    }
    if (v > best) {
      best = v;
      bestMove = code(m);
    }
    if (v > alpha) alpha = v;
    if (alpha >= beta) {
      if (calm) {
        s.killers[ply] = code(m);
        s.history[m.from * 64 + m.to]! += depth * depth;
      }
      break;
    }
  }
  if (played === 0) return check ? -MATE + ply : 0;
  s.memo.set(key, { depth, value: best, bound: best >= beta ? 1 : best <= start ? 2 : 0, move: bestMove });
  return best;
}

/** Kök hamleler en iyiden kötüye. Yalnız `slack` içindekilerin değeri kesindir. */
function ranked(position: ChessPosition, seen: readonly string[], maxDepth: number, limit: number, slack: number): { move: ChessMove; v: number }[] {
  const root = { ...position, board: Int8Array.from(position.board) };
  const s: Search = { nodes: 0, limit, memo: new Map(), seen: new Set(seen), killers: Array.from({ length: 64 }, () => -1), history: new Int32Array(4096) };
  let list = legalChess(position).map((move) => ({ move, v: 0 }));
  for (let depth = 1; depth <= maxDepth; depth++) {
    const done: { move: ChessMove; v: number }[] = [];
    let alpha = -Infinity;
    try {
      for (const { move } of list) {
        const low = alpha === -Infinity ? -MATE * 2 : alpha - slack - 1;
        const v = -search(s, next(root, move), depth - 1, -MATE * 2, -low, 1, true);
        done.push({ move, v });
        if (v > alpha) alpha = v;
      }
    } catch (error) {
      if (!(error instanceof OutOfNodes)) throw error;
      // Yarım kalan derinlikte önce en iyi hamle bakılır; ondan iyisi bulunduysa o alınır.
      if (done.length > 1) {
        const top = done.reduce((a, b) => (b.v > a.v ? b : a));
        if (top !== done[0]) list = [top, ...list.filter((x) => x.move !== top.move)];
      }
      break;
    }
    list = done.sort((a, b) => b.v - a.v);
    if (Math.abs(list[0]!.v) > MATE - 200) break;
  }
  return list;
}

/** İlk hamlelerde çeşit olsun: bilinen sağlam başlangıçlar (beyaz: e4, d4, c4, Af3). */
const OPENINGS: readonly ChessMove[] = [{ from: 52, to: 36 }, { from: 51, to: 35 }, { from: 50, to: 34 }, { from: 62, to: 45 }];

export function decideSatranc(view: SatrancView, level: Level, random: () => number): SatrancMove {
  const position = positionOf(view, chessSideOf(view, view.me));
  const moves = legalChess(position);
  const go = (m: ChessMove): SatrancMove => ({ type: "move", ...m });
  if (moves.length === 1) return go(moves[0]!);
  if (level !== "easy" && view.moves.length === 0) return go(pickRandom(OPENINGS, random));
  if (level === "easy") {
    if (random() < 0.2) return go(pickRandom(moves, random));
    const list = ranked(position, [], 1, 20_000, 150).map((r) => ({ ...r, v: r.v + random() * 130 }));
    return go(list.reduce((a, b) => (b.v > a.v ? b : a)).move);
  }
  // Öndeyken konumu tekrar etme (beraberliğe gitme): görülen konumlar 0 değerinde.
  const list = level === "hard" ? ranked(position, view.seen, 12, 160_000, 6) : ranked(position, view.seen, 3, 12_000, 25);
  // Başlarda birbirine yakın hamleler arasında çeşit.
  const slack = level === "medium" ? 25 : view.moves.length < 12 ? 6 : 0;
  const top = list[0]!.v;
  return go(pickRandom(list.filter((r) => r.v >= top - slack && Math.abs(top) < MATE - 200), random)?.move ?? list[0]!.move);
}

/** Alıştırma: bu hamleden sonra tarafımın mat edip etmediği (ekranda "tek hamlede mat" ipucu yok; testler kullanır). */
export const isMate = (position: ChessPosition, move: ChessMove): boolean => {
  const after = afterChess(position, move);
  return inCheck(after.board, after.side) && legalChess(after).length === 0;
};
