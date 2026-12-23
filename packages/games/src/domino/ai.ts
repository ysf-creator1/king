/**
 * Domino yapay zekâsı: yalnız görüşe bakar.
 * - Kolay: rastgele uyan taş.
 * - Orta: çifti ve ağır taşı erken bırakır, elinde çok olan sayıyı uçta tutar.
 * - Zor: görmediği taşları (pas geçilen sayılara uyarak) rastgele dağıtıp eli sonuna kadar dener; ortalaması en iyi
 *   olan hamleyi oynar.
 */
import { pickRandom, type Level } from "../core.js";
import { DOMINO_SET, dominoAllies, dominoEnds, dominoPlays, isDouble, pipSum, tilePips, type DominoMove, type DominoPlay, type DominoTile, type DominoView } from "./view.js";

const SAMPLES = 70;

/** Taşı koyunca uçta kalacak sayılar. */
function endsAfter(ends: readonly [number, number] | null, move: DominoPlay): [number, number] {
  const [a, b] = dominoEnds(move.tile);
  if (!ends) return [a, b];
  return move.end === "left" ? [a === ends[0] ? b : a, ends[1]] : [ends[0], a === ends[1] ? b : a];
}

function heuristic(hand: readonly DominoTile[], ends: readonly [number, number] | null, move: DominoPlay): number {
  const rest = hand.filter((t) => t !== move.tile);
  const [l, r] = endsAfter(ends, move);
  const match = rest.filter((t) => {
    const [a, b] = dominoEnds(t);
    return a === l || b === l || a === r || b === r;
  }).length;
  return tilePips(move.tile) + (isDouble(move.tile) ? 6 : 0) + match * 3;
}

function fastPlays(hand: readonly DominoTile[], ends: readonly [number, number]): DominoPlay[] {
  const out: DominoPlay[] = [];
  for (const tile of hand) {
    const a = Math.floor(tile / 7);
    const b = tile % 7;
    if (a === ends[0] || b === ends[0]) out.push({ type: "play", tile, end: "left" });
    if (ends[1] !== ends[0] && (a === ends[1] || b === ends[1])) out.push({ type: "play", tile, end: "right" });
  }
  return out;
}

/** Görülmeyen taşları dağıtır; bilinen eksiklere uymaya çalışır. */
function guess(view: DominoView, random: () => number): { hands: DominoTile[][]; stock: DominoTile[] } {
  const known = new Set([...view.hand, ...view.chain.map((c) => c.tile)]);
  const pool = DOMINO_SET.filter((t) => !known.has(t));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  const hands: DominoTile[][] = view.counts.map((_, seat) => (seat === view.me ? [...view.hand] : []));
  // En çok kısıtı olan önce alır.
  const seats = view.counts.map((_, s) => s).filter((s) => s !== view.me).sort((a, b) => view.lacks[b]!.length - view.lacks[a]!.length);
  for (const seat of seats) {
    const lacks = view.lacks[seat]!;
    while (hands[seat]!.length < view.counts[seat]!) {
      const at = pool.findIndex((t) => dominoEnds(t).every((e) => !lacks.includes(e)));
      hands[seat]!.push(...pool.splice(at < 0 ? 0 : at, 1));
    }
  }
  return { hands, stock: pool };
}

/** Eli sonuna kadar oynatır; benim tarafımın aldığı puan (eksi: verdiği). */
function playout(view: DominoView, first: DominoPlay, hands: DominoTile[][], stock: DominoTile[], random: () => number): number {
  const n = view.players;
  const allies = dominoAllies(view.rules, n, view.me);
  let ends: [number, number] | null = view.chain.length > 0 ? [view.chain[0]!.a, view.chain.at(-1)!.b] : null;
  let seat = view.me;
  let move: DominoPlay | undefined = first;
  let passes = 0;
  for (;;) {
    if (move) {
      ends = endsAfter(ends, move);
      hands[seat]!.splice(hands[seat]!.indexOf(move.tile), 1);
      passes = 0;
      if (hands[seat]!.length === 0) break;
    } else if (++passes >= n) break;
    seat = (seat + 1) % n;
    let options = fastPlays(hands[seat]!, ends!);
    while (options.length === 0 && view.rules.draw && stock.length > 0) {
      hands[seat]!.push(stock.pop()!);
      options = fastPlays(hands[seat]!, ends!);
    }
    move = undefined;
    let best = -Infinity;
    for (const o of options) {
      const v = heuristic(hands[seat]!, ends, o) + random() * 5;
      if (v > best) {
        best = v;
        move = o;
      }
    }
  }
  const left = hands.map(pipSum);
  let winner = seat;
  if (hands[seat]!.length > 0) {
    const low = Math.min(...left);
    const all = left.flatMap((v, s) => (v === low ? [s] : []));
    winner = all[0]!;
    if (all.some((s) => !dominoAllies(view.rules, n, winner).includes(s))) return 0;
  }
  const side = dominoAllies(view.rules, n, winner);
  const gain = left.reduce((sum, v, s) => sum + (side.includes(s) ? 0 : v), 0);
  return allies.includes(winner) ? gain + 10 : -(gain + 10) / (n === 2 || allies.length === 2 ? 1 : n - 1) - left[view.me]! * 0.3;
}

export function decideDomino(view: DominoView, level: Level, random: () => number): DominoMove {
  const plays = dominoPlays(view.hand, view.chain, view.opener);
  if (plays.length === 0) return view.rules.draw && view.stock > 0 ? { type: "draw" } : { type: "pass" };
  if (plays.length === 1) return plays[0]!;
  if (level === "easy") return pickRandom(plays, random);
  const ends: [number, number] | null = view.chain.length > 0 ? [view.chain[0]!.a, view.chain.at(-1)!.b] : null;
  const scores = plays.map((p) => heuristic(view.hand, ends, p));
  if (level === "hard") {
    scores.fill(0);
    for (let k = 0; k < SAMPLES; k++) {
      // Her aday aynı dağılımda denenir: şans farkı elenir.
      const { hands, stock } = guess(view, random);
      plays.forEach((p, i) => (scores[i]! += playout(view, p, hands.map((h) => [...h]), [...stock], random)));
    }
  }
  return plays[scores.indexOf(Math.max(...scores))]!;
}
