/**
 * Perişan yapay zekâsı: yalnız görüşe bakar (game.ts'i içeri alamaz).
 * - Kolay: pere girmeyen taşlardan birini atar, göstergeyi unutabilir.
 * - Orta: Okey'deki gibi elini ilerletir; ayrıca elde kalırsa ceza yazacak büyük tek taşları önce atar.
 * - Zor: cezayı ortadaki taş azaldıkça daha çok tartar, sağındakinin (hep rakip) topladığı
 *   taşlara yakın taşı atmaktan kaçınır ve sonraki çekişte elin ne kadar ilerleyeceğine bakar (Okey'deki gibi).
 */
import { pickRandom, type Level } from "../core.js";
import { handStrength, outlook, unseen } from "../okey/ai.js";
import { leftTile } from "../okey/view.js";
import { solve } from "../tiles/solver.js";
import { WILD, colorOfKind, faceOf, kindOf, numberOfKind } from "../tiles/tiles.js";
import { penaltyOf, perisanFinishingTiles, weightedSum, type PerisanMove, type PerisanView } from "./view.js";

/** Aynı renkte yan yana / bir boşluklu ya da aynı sayı farklı renk: yarım per. */
function related(a: number, b: number): boolean {
  if (a === b) return false;
  const [na, nb] = [numberOfKind(a), numberOfKind(b)];
  if (colorOfKind(a) === colorOfKind(b)) return Math.abs(na - nb) <= 2;
  return na === nb;
}

const distinct = (tiles: readonly number[]): number[] => {
  const seen = new Set<number>();
  return tiles.filter((t) => !seen.has(kindOf(t)) && seen.add(kindOf(t)) !== undefined);
};

/** Desteden ortalama kaç tur kaldı (0 başta, 1 sonda): ceza o oranda önemli. */
const lateness = (view: PerisanView): number => 1 - Math.min(1, view.pileCount / 48);

/** Sonraki oyuncunun topladığı taşlara yakınlık. */
function danger(tile: number, view: PerisanView): number {
  const face = faceOf(tile, view.okey);
  if (face === WILD) return 50;
  const next = (view.me + 1) % view.players;
  return view.taken[next]!.reduce((risk, t) => {
    const other = faceOf(t, view.okey);
    return risk + (other !== WILD && related(face, other) ? 2 : 0);
  }, 0);
}

function bestDiscard(view: PerisanView, level: Level, random: () => number): number {
  const hand = view.hand;
  const options = distinct(hand).filter((t) => faceOf(t, view.okey) !== WILD);
  const candidates = options.length > 0 ? options : [...hand];
  if (level === "easy") {
    const rest = solve(hand, view.okey).rest.filter((t) => candidates.includes(t));
    return pickRandom(rest.length > 0 ? rest : candidates, random);
  }
  // Ceza ağırlığı: perdeki bir taş ~10 puan değerinde; sonlara doğru elde kalan her sayı daha pahalı.
  const weight = level === "medium" ? 0.35 : 0.35 + 0.4 * lateness(view);
  const scored = candidates.map((tile) => {
    const rest = hand.filter((t) => t !== tile);
    let score = handStrength(rest, view.okey, true) - weight * weightedSum(penaltyOf(rest, view.okey)) + random() * 0.01;
    if (level !== "medium") score -= 0.2 * danger(tile, view);
    return { tile, score };
  });
  if (level === "medium") return scored.reduce((a, b) => (b.score > a.score ? b : a)).tile;
  // Zor: en iyi altı aday için sonraki çekişte elin ne kadar ilerleyeceği (görünmeyen taşlara göre).
  const left = unseen(view);
  const refined = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map(({ tile, score }) => ({ tile, score: score + 1.0 * outlook(hand.filter((t) => t !== tile), view.okey, true, left) }));
  return refined.reduce((a, b) => (b.score > a.score ? b : a)).tile;
}

export function decidePerisan(view: PerisanView, level: Level, random: () => number): PerisanMove {
  if (view.canShow && (level !== "easy" || random() < 0.6)) return { type: "show" };

  if (view.step === "draw") {
    const left = leftTile(view);
    if (left === null) return { type: "draw", from: "pile" };
    if (faceOf(left, view.okey) === WILD) return { type: "draw", from: "left" };
    const hand = [...view.hand, left];
    if (perisanFinishingTiles({ hand, okey: view.okey, step: "discard" }).some((t) => t !== left)) return { type: "draw", from: "left" };
    if (level === "easy") {
      const helps = solve(hand, view.okey).value > solve(view.hand, view.okey).value;
      return { type: "draw", from: helps && random() < 0.5 ? "left" : "pile" };
    }
    const now = handStrength(view.hand, view.okey, true);
    const after = Math.max(...distinct(hand).filter((t) => t !== left).map((t) => handStrength(hand.filter((x) => x !== t), view.okey, true)));
    return { type: "draw", from: after > now + (level === "medium" ? 5 : 7) ? "left" : "pile" };
  }

  const finishing = perisanFinishingTiles(view);
  if (finishing.length > 0) return { type: "finish", tile: finishing[0]! };
  return { type: "discard", tile: bestDiscard(view, level, random) };
}
