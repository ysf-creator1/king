/**
 * Okey yapay zekâsı: yalnız görüşe bakar.
 * - Kolay: pere girmeyen taşlardan birini atar, soldaki taşı nadiren görür, göstergeyi unutabilir.
 * - Orta: kalan eli değerlendirir (perdeki taş, yarım perler, çift yolu), soldan yarıyorsa alır.
 * - Zor: ayrıca hangi taşların elini ilerleteceğini sayar (görünen taşlar düşülür) ve sonraki
 *   oyuncunun aldığı taşlara yakın taşı atmaktan kaçınır.
 */
import { pickRandom, type Level } from "../core.js";
import { solve, solvePairs } from "../tiles/solver.js";
import { FAKE, KINDS, WILD, colorOfKind, faceOf, kindFrom, kindOf, numberOfKind } from "../tiles/tiles.js";
import { finishGroups, finishingTiles, leftTile, type OkeyMove, type OkeyView } from "./view.js";

/** Aynı renkte yan yana / bir boşluklu ya da aynı sayı farklı renk: yarım per. */
function related(a: number, b: number): number {
  if (a === b) return 0;
  const [na, nb] = [numberOfKind(a), numberOfKind(b)];
  if (colorOfKind(a) === colorOfKind(b)) {
    const gap = Math.min(Math.abs(na - nb), 13 - Math.abs(na - nb) === 1 || 13 - Math.abs(na - nb) === 2 ? 13 - Math.abs(na - nb) : 99);
    return gap === 1 ? 1 : gap === 2 ? 0.7 : 0;
  }
  return na === nb ? 1 : 0;
}

/** Elin gücü: büyük daha iyi. Perdeki her taş 10; dışarıdakilerin yarım per bağları; çift yolu ayrı. */
export function handStrength(hand: readonly number[], okey: number, pairsAllowed: boolean): number {
  const best = solve(hand, okey);
  const loose = best.rest.map((t) => faceOf(t, okey)).filter((f) => f !== WILD);
  const wilds = best.rest.length - loose.length;
  const all = hand.map((t) => faceOf(t, okey)).filter((f) => f !== WILD);
  let links = 0;
  for (const face of loose) links += Math.min(2, loose.reduce((sum, other) => sum + related(face, other), 0)) + 0.15 * Math.min(2, all.reduce((s, o) => s + related(face, o), 0));
  const melds = best.value * 10 + links * 2.2 + wilds * 14;
  if (!pairsAllowed) return melds;
  // Yedi çift: 5 çiftten azken per yolu neredeyse hep daha hızlı.
  const pairs = solvePairs(hand, okey).pairs.length;
  return Math.max(melds, pairs >= 4 ? pairs * 20 + 4 : 0);
}

const distinct = (tiles: readonly number[]): number[] => {
  const seen = new Set<number>();
  return tiles.filter((t) => !seen.has(kindOf(t)) && seen.add(kindOf(t)) !== undefined);
};

/** Henüz görmediğim taşların türlere göre adedi. */
export function unseen(view: Pick<OkeyView, "indicator" | "hand" | "discards" | "taken">): Uint8Array {
  const left = new Uint8Array(KINDS).fill(2);
  for (const tile of [view.indicator, ...view.hand, ...view.discards.flat(), ...view.taken.flat().filter((t) => !view.hand.includes(t))]) left[kindOf(tile)]!--;
  return left;
}

/** Bir sonraki çekişte elin ne kadar ilerleyeceğinin beklenen değeri. */
export function outlook(hand: readonly number[], okey: number, pairsAllowed: boolean, left: Uint8Array): number {
  const base = solve(hand, okey).value;
  const pairBase = pairsAllowed ? solvePairs(hand, okey).pairs.length : 0;
  let total = 0;
  let gain = 0;
  for (let kind = 0; kind < KINDS; kind++) {
    const n = left[kind]!;
    if (n === 0) continue;
    total += n;
    const tile = hand.includes(kind) ? kind + KINDS : kind;
    const next = [...hand, tile];
    const value = solve(next, okey).value;
    if (value > base) gain += n * (value - base);
    // Biten el: bu taş gelince bitiliyor.
    if (value === 15 || (value === 14 && base >= 11)) gain += n * 25;
    if (pairBase >= 5 && solvePairs(next, okey).pairs.length > pairBase) gain += n * (pairBase === 6 ? 25 : 4);
  }
  return total === 0 ? 0 : (gain / total) * 10;
}

/** Sonraki oyuncunun işine yarama ihtimali: aldığı taşlara yakınlık; çıkmış eşler azaltır. */
function danger(tile: number, view: OkeyView, left: Uint8Array): number {
  const face = faceOf(tile, view.okey);
  if (face === WILD) return 50;
  const next = (view.me + 1) % view.players;
  let risk = 0;
  for (const taken of view.taken[next]!) {
    const other = faceOf(taken, view.okey);
    if (other !== WILD) risk += related(face, other) * 2;
  }
  for (const dropped of view.discards[next]!.slice(-6)) {
    const other = faceOf(dropped, view.okey);
    if (other !== WILD && related(face, other) > 0) risk -= 0.8;
  }
  const number = numberOfKind(face);
  const color = colorOfKind(face);
  let partners = 0;
  for (let c = 0; c < 4; c++) if (c !== color) partners += left[kindFrom(c, number)]!;
  for (const d of [-1, 1]) if (number + d >= 1 && number + d <= 13) partners += left[kindFrom(color, number + d)]!;
  return risk + partners * 0.15;
}

function bestDiscard(view: OkeyView, hand: readonly number[], level: Level, random: () => number): { tile: number; score: number } {
  const pairsAllowed = view.rules.pairsFinish;
  const options = distinct(hand).filter((t) => faceOf(t, view.okey) !== WILD);
  const candidates = options.length > 0 ? options : [...hand];
  if (level === "easy") {
    // Pere girmeyenlerden rastgele; üçte bir olasılıkla yarım peri bozar.
    const rest = solve(hand, view.okey).rest.filter((t) => candidates.includes(t));
    const pool = rest.length > 0 ? rest : candidates;
    const lonely = pool.filter((t) => pool.every((o) => o === t || faceOf(o, view.okey) === WILD || related(faceOf(t, view.okey), faceOf(o, view.okey)) === 0));
    return { tile: pickRandom(lonely.length > 0 && random() < 0.66 ? lonely : pool, random), score: 0 };
  }
  const ranked = candidates
    .map((tile) => ({ tile, score: handStrength(hand.filter((t) => t !== tile), view.okey, pairsAllowed) + random() * 0.01 }))
    .sort((a, b) => b.score - a.score);
  if (level === "medium") return ranked[0]!;
  const left = unseen(view);
  const refined = ranked.slice(0, 6).map(({ tile, score }) => ({ tile, score: score + 1.6 * outlook(hand.filter((t) => t !== tile), view.okey, pairsAllowed, left) - 0.3 * danger(tile, view, left) }));
  return refined.reduce((a, b) => (b.score > a.score ? b : a));
}

export function decideOkey(view: OkeyView, level: Level, random: () => number): OkeyMove {
  if (view.canShow && (level !== "easy" || random() < 0.6)) return { type: "show" };

  if (view.step === "draw") {
    const left = leftTile(view);
    if (left === null) return { type: "draw", from: "pile" };
    const hand = [...view.hand, left];
    if (faceOf(left, view.okey) === WILD) return { type: "draw", from: "left" };
    if (distinct(hand).some((t) => t !== left && finishGroups(hand, t, view.okey, view.rules.pairsFinish))) return { type: "draw", from: "left" };
    if (level === "easy") {
      const helps = solve(hand, view.okey).value > solve(view.hand, view.okey).value;
      return { type: "draw", from: helps && random() < 0.5 ? "left" : "pile" };
    }
    // Soldaki taşla oluşan el, taşsız elden belirgin iyiyse al: yerden çekmek de ortalama bir şey getirir.
    const now = handStrength(view.hand, view.okey, view.rules.pairsFinish);
    const after = Math.max(...distinct(hand).filter((t) => t !== left).map((t) => handStrength(hand.filter((x) => x !== t), view.okey, view.rules.pairsFinish)));
    return { type: "draw", from: after > now + (level === "hard" ? 7 : 5) ? "left" : "pile" };
  }

  const finishing = finishingTiles(view);
  if (finishing.length > 0) return { type: "finish", tile: finishing[0]! };
  return { type: "discard", tile: bestDiscard(view, view.hand, level, random).tile };
}

/** Sahte okeyin türü dışarıda da gerekiyor (ekran yazısı). */
export const isFakeOkey = (tile: number): boolean => kindOf(tile) === FAKE;
