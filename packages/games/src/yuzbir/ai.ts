/**
 * 101 yapay zekâsı: yalnız görüşe bakar.
 * - Kolay: açma ve işleme fırsatlarını bazen kaçırır, atacağı taşı kabaca seçer.
 * - Orta: açabildiği anda açar, işleyen her taşı işler, elini bozmayan taşı atar.
 * - Zor: ayrıca hangi taşların gelme ihtimali kaldığını sayar, çift yolunu hesaba katar, okeyi
 *   bitişe saklar ve sonraki oyuncunun işine yarayacak taşı atmamaya çalışır.
 */
import { pickRandom, type Level } from "../core.js";
import { solve, solvePairs } from "../tiles/solver.js";
import { KINDS, WILD, colorOfKind, faceOf, kindFrom, kindOf, numberOfKind } from "../tiles/tiles.js";
import { discardFine, fittingMeld, handPairs, swappableMeld, layProblem, leftDiscard, tilePoints, type YuzBirMove, type YuzBirView } from "./view.js";

const groupsOf = (hand: readonly number[], okey: number, goal: "points" | "tiles" = "points") => solve(hand, okey, goal, false);

/** Yere konacak gruplar: hepsi birden inince elde taş kalmıyorsa biri elde tutulur (son taş atılır). */
function leaveOne(groups: readonly (readonly number[])[], hand: readonly number[]): number[][] {
  const all = groups.map((g) => [...g]);
  if (all.flat().length < hand.length) return all;
  const long = all.find((g) => g.length > 3);
  if (long) {
    long.pop();
    return all;
  }
  all.pop();
  return all;
}

/** Şu elle (gerekirse `must` taşını içererek) açılabilir mi; açılırsa gruplar. */
export function openingGroups(view: YuzBirView, hand: readonly number[] = view.hand, must: number | null = view.must): number[][] | null {
  const test = { ...view, hand, must };
  const usable = (groups: readonly (readonly number[])[]) => {
    const list = leaveOne(groups, hand);
    return list.length > 0 && layProblem(test, list) === null ? list : null;
  };
  // Elden bitme: bir taş hariç hepsi perde.
  const whole = groupsOf(hand, view.okey, "tiles");
  if (whole.rest.length <= 1) {
    const list = usable(whole.melds.map((m) => m.tiles));
    if (list) return list;
  }
  const best = groupsOf(hand, view.okey);
  const melds = best.melds.length > 0 ? usable(best.melds.map((m) => m.tiles)) : null;
  if (melds) return melds;
  const pairs = solvePairs(hand, view.okey).pairs;
  return pairs.length >= view.need.pairs ? usable(pairs) : null;
}

/** Açtıktan sonra elden indirilebilecek yeni perler ya da çiftler. */
function moreGroups(view: YuzBirView): number[][] | null {
  const open = view.opened[view.me];
  const groups = open === "pairs" ? solvePairs(view.hand, view.okey).pairs.map((p) => [...p]) : groupsOf(view.hand, view.okey).melds.map((m) => [...m.tiles]);
  if (groups.length === 0) return null;
  const list = leaveOne(groups, view.hand);
  return list.length > 0 && layProblem(view, list) === null ? list : null;
}

/** Henüz görmediğim taşların türlere göre adedi. */
function unseen(view: YuzBirView): Uint8Array {
  const left = new Uint8Array(KINDS).fill(2);
  for (const tile of [view.indicator, ...view.hand, ...view.discards.flat(), ...view.table.flatMap((m) => m.tiles)]) left[kindOf(tile)]!--;
  return left;
}

/** Perde olmayan taşın per olma umudu: yanındaki ve aynı sayıdaki taşlar, gelme ihtimaliyle. */
function hope(face: number, others: readonly number[], left: Uint8Array | null): number {
  const color = colorOfKind(face);
  const number = numberOfKind(face);
  const remaining = (kind: number) => (left === null ? 1 : left[kind]! / 1.5);
  let sum = 0;
  for (const other of others) {
    if (other === face) continue;
    const [c, n] = [colorOfKind(other), numberOfKind(other)];
    if (c === color) {
      const gap = Math.abs(n - number);
      const low = Math.min(n, number);
      if (gap === 1) sum += 0.5 * ((low > 1 ? remaining(kindFrom(c, low - 1)) : 0) + (low < 12 ? remaining(kindFrom(c, low + 2)) : 0));
      else if (gap === 2) sum += 0.5 * remaining(kindFrom(c, low + 1));
    } else if (n === number) {
      for (let k = 0; k < 4; k++) if (k !== c && k !== color) sum += 0.45 * remaining(kindFrom(k, number));
    }
  }
  return Math.min(sum, 2);
}

/** Açmadan önce elin değeri: perlerdeki puan, yarım perlerin umudu, çift yolu. Büyük iyi. */
function openStrength(hand: readonly number[], view: YuzBirView, left: Uint8Array | null): number {
  const best = groupsOf(hand, view.okey);
  const loose = best.rest.map((t) => faceOf(t, view.okey)).filter((f) => f !== WILD);
  const all = hand.map((t) => faceOf(t, view.okey)).filter((f) => f !== WILD);
  let links = 0;
  for (const face of loose) links += hope(face, all, left) * numberOfKind(face) * 0.55;
  const wilds = best.rest.length - loose.length;
  const melds = (best.value + links * 0.75 + wilds * 18) / view.need.points;
  const pairs = solvePairs(hand, view.okey).pairs.length / view.need.pairs;
  return Math.max(melds, pairs >= 0.6 ? pairs * 0.92 : 0);
}

/** Sonraki çekişin ağırlığı (1500 elde ölçüldü; 0,3–2 arası aynı). */
const OUTLOOK = 1;

const distinct = (tiles: readonly number[]): number[] => {
  const seen = new Set<number>();
  return tiles.filter((t) => !seen.has(kindOf(t)) && seen.add(kindOf(t)) !== undefined);
};

/** Sıradaki çekişte (görünmeyen taşlardan biri) elin açılma ihtimali ve beklenen puan artışı. */
function outlook(rest: readonly number[], view: YuzBirView, left: Uint8Array): number {
  const base = groupsOf(rest, view.okey).value;
  let total = 0;
  let gain = 0;
  for (let kind = 0; kind < KINDS; kind++) {
    const n = left[kind]!;
    if (n === 0) continue;
    total += n;
    const hand = [...rest, rest.includes(kind) ? kind + KINDS : kind];
    const value = groupsOf(hand, view.okey).value;
    if (value >= view.need.points || (value < view.need.points && solvePairs(hand, view.okey).pairs.length >= view.need.pairs)) gain += n * 60;
    gain += n * Math.max(0, value - base);
  }
  return total === 0 ? 0 : gain / total;
}

function chooseDiscard(view: YuzBirView, level: Level, random: () => number): number {
  const { hand, okey } = view;
  if (hand.length === 1) return hand[0]!;
  const options = distinct(hand);
  const clean = options.filter((t) => discardFine(view, t) === null && faceOf(t, okey) !== WILD);
  // Her taş ceza getiriyorsa okeyi değil en büyük taşı at.
  const pool = clean.length > 0 ? clean : options.filter((t) => faceOf(t, okey) !== WILD);
  if (pool.length === 0) return hand[0]!;
  if (level === "easy") {
    const rest = groupsOf(hand, okey).rest.filter((t) => pool.includes(t));
    const loose = rest.length > 0 ? rest : pool;
    return pickRandom(loose, random);
  }
  const left = level === "hard" ? unseen(view) : null;
  const opened = view.opened[view.me] !== null;
  const score = (tile: number): number => {
    const rest = hand.filter((t) => t !== tile);
    if (!opened) return openStrength(rest, view, left) * 100 + tilePoints(tile, okey) * 0.05;
    // Açtıktan sonra: elde az puan kalsın, ama per olacak taşlar dursun.
    const faces = rest.map((t) => faceOf(t, okey)).filter((f) => f !== WILD);
    const own = faceOf(tile, okey);
    const pairs = view.opened[view.me] === "pairs" && rest.some((t) => kindOf(t) === kindOf(tile));
    return tilePoints(tile, okey) - (pairs ? 14 : hope(own, faces, left) * 5);
  };
  // Zor: sonraki oyuncu açtıysa, elinde işine yarayabilecek taş vermesin diye çıkmış türleri yeğler.
  const next = (view.me + 1) % view.players;
  const safety = (tile: number) => (left !== null && view.opened[next] !== null ? -0.6 * hope(faceOf(tile, okey), [], left) - 0.4 * left[kindOf(tile)]! : 0);
  let ranked = pool.map((tile) => ({ tile, value: score(tile) + safety(tile) + random() * 0.01 })).sort((a, b) => b.value - a.value);
  if (left !== null && !opened) {
    ranked = ranked
      .slice(0, 7)
      .map(({ tile, value }) => ({ tile, value: value + OUTLOOK * outlook(hand.filter((t) => t !== tile), view, left) }))
      .sort((a, b) => b.value - a.value);
  }
  return ranked[0]!.tile;
}

function chooseDraw(view: YuzBirView, level: Level, random: () => number): YuzBirMove {
  const pile: YuzBirMove = { type: "draw", from: "pile" };
  const take: YuzBirMove = { type: "draw", from: "left" };
  const tile = leftDiscard(view);
  if (tile === null || (level === "easy" && random() < 0.5)) return pile;
  const hand = [...view.hand, tile];
  if (view.opened[view.me] === null) return openingGroups(view, hand, tile) === null ? pile : take;
  if (fittingMeld(view.table, tile, view.okey) !== null) return take;
  const groups = moreGroups({ ...view, hand });
  return groups !== null && groups.flat().includes(tile) ? take : pile;
}

export function decideYuzBir(view: YuzBirView, level: Level, random: () => number): YuzBirMove {
  if (view.step === "draw") return chooseDraw(view, level, random);
  const opened = view.opened[view.me] !== null;
  if (!opened) {
    const groups = view.must === null && level === "easy" && random() < 0.35 ? null : openingGroups(view);
    if (groups) return { type: "lay", groups };
    return view.must === null ? { type: "discard", tile: chooseDiscard(view, level, random) } : { type: "putBack" };
  }

  const groups = moreGroups(view);
  if (groups && (view.must === null || groups.flat().includes(view.must) || fittingMeld(view.table, view.must, view.okey) !== null)) return { type: "lay", groups };
  // Per açtıysa ve yerde çift varsa elindeki çiftleri de indirir.
  const pairs = view.opened[view.me] === "melds" ? handPairs(view) : null;
  if (pairs && (view.must === null || pairs.flat().includes(view.must) || fittingMeld(view.table, view.must, view.okey) !== null)) return { type: "lay", groups: pairs };

  // Yerdeki okeyi alabiliyorsa alır (Kolay bazen görmez).
  for (const tile of view.hand) {
    const meld = swappableMeld(view.table, tile, view.okey);
    // Kolay yarı yarıya, Orta arada bir görmez; Zor hiç kaçırmaz.
    if (meld && !(level === "easy" && random() < 0.5) && !(level === "medium" && random() < 0.3)) return { type: "swap", tile, meld: meld.id };
  }

  if (view.hand.length > 1) {
    // Soldan alınan taş önce; okey en sona kalır (okeyle bitmek puanı katlar).
    const order = [...view.hand].sort((a, b) => Number(b === view.must) - Number(a === view.must) || Number(faceOf(a, view.okey) === WILD) - Number(faceOf(b, view.okey) === WILD));
    for (const tile of order) {
      if (faceOf(tile, view.okey) === WILD && view.hand.length > 2 && view.pileCount > 6) continue;
      if (tile !== view.must && random() < (level === "easy" ? 0.3 : level === "medium" ? 0.15 : 0)) continue;
      const fit = fittingMeld(view.table, tile, view.okey);
      if (fit) return { type: "add", tile, meld: fit.meld.id, end: fit.end };
    }
  }
  if (view.must !== null) return { type: "putBack" };
  return { type: "discard", tile: chooseDiscard(view, level, random) };
}
