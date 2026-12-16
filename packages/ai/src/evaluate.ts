/**
 * Kart kararı: Ekstra zor ve Koç aynı işlevi kullanır. Koçun önerisi, Ekstra zor'un o durumda
 * oynayacağı karttır (docs/AI.md "Koç: öneri = Ekstra zor'un hamlesi").
 *
 * 1. Eş kartlar tek seçenektir (`cardClasses`): hangisi oynansa sonuç aynı.
 * 2. Her seçenek aynı örneklenmiş dağıtımlarla el sonuna kadar oynatılır (`rollout`; oyuncular Zor gibi
 *    oynar). Örnekler YALNIZ çıkarımlara dayanır; gerçek ellere bakılmaz.
 * 3. Karar en yüksek beklenen puandır. O seçenek oyunun amacına ters düşüyorsa (kozda eli almıyor,
 *    El Almaz'da eli alıyor, cezalı kartlı oyunlarda ceza yiyebiliyor) ve amaca uyan bir seçenek ondan
 *    ancak hesabın hata payı kadar gerideyse amaca uyan seçilir: ikisi eşitken oyunun gereği olan hamle.
 */
import {
  SEATS,
  SUITS,
  isPenaltyCard,
  rankOf,
  suitOf,
  trickWinner,
  type CardId,
  type PlayerView,
  type Suit,
} from "@king/engine/view";
import { CARD_COUNT, indexOf } from "./cardIndex.js";
import { scoreCards } from "./heuristics.js";
import { infer, type Inference } from "./inference.js";
import { contextFromView, countingKnowledge } from "./knowledge.js";
import { sampleHands } from "./sample.js";
import { createCardFate, rollout, type FirstTrickStats, type SimStart } from "./simulate.js";

export interface EvalOptions {
  /** En çok örnek (dağıtım) sayısı. */
  readonly samples: number;
  /** Süre dolsa da en az bu kadar örnek alınır. */
  readonly minSamples: number;
  /** Güvenlik süresi (ms); 0: sınırsız. */
  readonly timeBudgetMs: number;
  /** Süre ölçümü (test için değiştirilebilir). */
  readonly now?: () => number;
  /** Kartların sonraki ellerdeki akıbetini say (Koç gerekçeleri için). */
  readonly fate?: boolean;
  /** Eşitlikte amaca uyan seçenek (varsayılan açık; güç karşılaştırmasında kapatılır). */
  readonly aimTieBreak?: boolean;
  /** Eşitlik payı, standart hata cinsinden (varsayılan `AIM_Z`). */
  readonly aimZ?: number;
}

/** Eş kartlardan oluşan seçenek. */
export interface CardClass {
  /** Eş kartlar, küçükten büyüğe. */
  readonly cards: readonly CardId[];
  /** Gösterilen ve oynanan kart: kozda en küçüğü (büyükler saklanır), cezalarda en büyüğü (büyükler erir). */
  readonly card: CardId;
}

export interface ClassSim {
  readonly n: number;
  /** [seçenek][örnek] → bu andan el sonuna puan. */
  readonly totals: readonly Float64Array[];
  readonly mean: readonly number[];
  /** Yerdeki eli alma olasılığı. */
  readonly win: readonly number[];
  /** Eli alıp ceza yeme olasılığı. */
  readonly penalty: readonly number[];
  /** Eli alıp sonra oynayanlardan cezalı kart yeme olasılığı. */
  readonly added: readonly number[];
  /** Eli alıp, sonra oynayanlardan rengi izlemeden atılan cezayı yeme olasılığı, koltuk başına. */
  readonly dumps: readonly (readonly number[])[];
  /** Yerdeki elden beklenen puan. */
  readonly firstScore: readonly number[];
  /** [seçenek][kart dizini] → bu seçenek oynanınca elimdeki kartın bir el alma olasılığı (`fate`). */
  readonly laterWin: readonly Float64Array[];
  /** [seçenek][kart dizini] → o kartın aldığı elden puan, örnek başına ortalama (`fate`; almazsa 0). */
  readonly laterScore: readonly Float64Array[];
}

/**
 * Oyunun amacı, kontratın neyi cezalandırdığına göre: kozda eli almak (`win`); El Almaz'da ve Son
 * İki'nin son iki elinde eli almamak (`avoidTricks`); Kupa, Erkek, Kız, Rıfkı'da cezalı kart yememek
 * (`avoidPenalties`: temiz eli alıp büyük kart eritmek amaca ters değildir). Son İki'nin baştaki
 * ellerinde amaç yok.
 */
export type Aim = "win" | "avoidTricks" | "avoidPenalties";

export interface CardDecision {
  readonly inference: Inference;
  readonly classes: readonly CardClass[];
  readonly sim: ClassSim;
  /** Zor'un sezgisel puanı, seçenek başına (eş kartların en iyisi); tam eşitlikte karar verir. */
  readonly natural: readonly number[];
  /** En yüksek beklenen puanlı seçenek. */
  readonly evBest: number;
  /** Karar: `evBest` ya da eşitlikte amaca uyan seçenek. */
  readonly choice: number;
  readonly aim: Aim | null;
}

/** Amaca uyan seçenek: kozda en az bu olasılıkla alır, El Almaz'da en çok bu olasılıkla alır, cezalı kartlı oyunlarda en çok bu olasılıkla ceza yer. */
export const AIM_SURE_WIN = 0.9;
export const AIM_SURE_AVOID = 0.1;
export const AIM_SAFE_PENALTY = 0.05;
/** Cezalı kartlı oyunlarda bu olasılıkla ceza yiyebilen seçenek amaca ters sayılır. */
export const AIM_PENALTY_RISK = 0.25;
/**
 * Eşitlik payı: `AIM_Z` standart hata ya da `AIM_FLOOR` puan, hangisi büyükse (Koçun "İyi" derecesiyle
 * aynı ölçü: DEFAULT_THRESHOLDS). Az örnekle gürültü çok büyükken belirgin kötü hamle seçilmesin diye
 * hiçbir zaman kontrat biriminin `AIM_CAP` katından çok değil.
 */
export const AIM_Z = 2;
export const AIM_FLOOR = 5;
const AIM_CAP = 0.5;

export function aimOf(view: PlayerView): Aim | null {
  switch (view.contract) {
    case null:
      return null;
    case "koz":
      return "win";
    case "elAlmaz":
      return "avoidTricks";
    case "sonIki":
      return view.trickHistory.length >= 11 ? "avoidTricks" : null;
    default:
      return "avoidPenalties";
  }
}

/** Seçenek oyunun amacına uyuyor mu (`win`: yerdeki eli alma, `penalty`: yerdeki elden ceza yeme olasılığı). */
export function fitsAim(aim: Aim, win: number, penalty: number): boolean {
  if (aim === "win") return win >= AIM_SURE_WIN;
  if (aim === "avoidTricks") return win <= AIM_SURE_AVOID;
  return penalty <= AIM_SAFE_PENALTY;
}

/** Seçenek amaca ters mi (kozda büyük olasılıkla almıyor, El Almaz'da büyük olasılıkla alıyor, ceza yiyebiliyor). */
export function againstAim(aim: Aim, win: number, penalty: number): boolean {
  if (aim === "win") return win < 0.5;
  if (aim === "avoidTricks") return win >= 0.5;
  return penalty >= AIM_PENALTY_RISK;
}

/** Eşli farkın standart hatası (aynı örneklerle denenen iki seçenek). */
export function pairNoise(a: Float64Array, b: Float64Array, n: number): number {
  if (n < 2) return Infinity;
  let sum = 0;
  let sq = 0;
  for (let i = 0; i < n; i++) {
    const d = a[i]! - b[i]!;
    sum += d;
    sq += d * d;
  }
  const mean = sum / n;
  const variance = Math.max(0, (sq - n * mean * mean) / (n - 1));
  return Math.sqrt(variance / n);
}

/** Yerdeki kartı geçer mi (aynı renkte büyük ya da koz). */
function beats(card: CardId, best: CardId, trump: Suit | null): boolean {
  if (suitOf(card) === suitOf(best)) return rankOf(card) > rankOf(best);
  return trump !== null && suitOf(card) === trump;
}

/**
 * Eş kartlar: aynı renkte, aralarında rakiplerde olabilecek kart olmayan, ceza durumu aynı ve yerdeki
 * eli ikisi de alan ya da ikisi de almayan yasal kartlar. Hangisi oynansa sonuç aynıdır (yerdeki
 * kartlar el bitince çıkar; yalnız eli kimin aldığını değiştirebilirler). Gruplar renk ve değer sırasıyla.
 */
export function cardClasses(view: PlayerView, legal: readonly CardId[]): CardId[][] {
  const contract = view.contract;
  if (contract === null) throw new Error("Kontrat seçilmeden kart önerilmez");
  const seen = new Set<CardId>(view.hand);
  for (const t of view.trickHistory) for (const p of t.plays) seen.add(p.card);
  for (const p of view.currentTrick.plays) seen.add(p.card);
  const plays = view.currentTrick.plays;
  const winner = plays.length > 0 ? trickWinner(plays, view.trump) : null;
  const highest = winner === null ? null : plays.find((p) => p.seat === winner)!.card;
  const winsNow = (c: CardId) => highest !== null && beats(c, highest, view.trump);
  const unseenBetween = (a: CardId, b: CardId) => {
    for (let r = rankOf(a) + 1; r < rankOf(b); r++) if (!seen.has(`${suitOf(a)}${r}` as CardId)) return true;
    return false;
  };
  const out: CardId[][] = [];
  for (const suit of SUITS) {
    const cards = legal.filter((c) => suitOf(c) === suit).sort((a, b) => rankOf(a) - rankOf(b));
    let group: CardId[] = [];
    for (const c of cards) {
      const prev = group[group.length - 1];
      const split =
        prev !== undefined &&
        (isPenaltyCard(contract, prev) !== isPenaltyCard(contract, c) || winsNow(prev) !== winsNow(c) || unseenBetween(prev, c));
      if (split) {
        out.push(group);
        group = [];
      }
      group.push(c);
    }
    if (group.length > 0) out.push(group);
  }
  return out;
}

function simulateClasses(view: PlayerView, reps: readonly CardId[], rng: () => number, options: EvalOptions, inference: Inference): ClassSim {
  const now = options.now ?? Date.now;
  const started = now();
  const ctx = contextFromView(view, reps);
  const played = new Array<boolean>(CARD_COUNT).fill(false);
  for (const t of view.trickHistory) for (const p of t.plays) played[indexOf(p.card)] = true;
  for (const p of view.currentTrick.plays) played[indexOf(p.card)] = true;
  const voids = SEATS.map((s) => SUITS.map((suit) => inference.voids[s].includes(suit)));
  const base: Omit<SimStart, "hands"> = {
    rules: view.rules,
    contract: ctx.contract,
    trump: ctx.trump,
    me: view.seat,
    trick: ctx.trick,
    trickIndex: ctx.trickIndex,
    trumpBroken: view.trumpBroken,
    heartsBroken: view.heartsBroken,
    played,
    voids,
    penaltiesLeft: ctx.penaltiesLeft,
  };
  const k = reps.length;
  const cap = Math.max(options.minSamples, options.samples);
  const totals = reps.map(() => new Float64Array(cap));
  const wins = new Float64Array(k);
  const pens = new Float64Array(k);
  const adds = new Float64Array(k);
  const dumps = reps.map(() => [0, 0, 0, 0]);
  const stats: FirstTrickStats = { won: false, score: 0, added: 0, dumpSeat: -1 };
  const fate = options.fate ? createCardFate() : undefined;
  const mine = ctx.hand;
  const firsts = new Float64Array(k);
  const laterWin = reps.map(() => new Float64Array(options.fate ? CARD_COUNT : 0));
  const laterScore = reps.map(() => new Float64Array(options.fate ? CARD_COUNT : 0));
  let done = 0;
  const outOfTime = () => options.timeBudgetMs > 0 && done >= options.minSamples && now() - started > options.timeBudgetMs;
  while (done < cap && !outOfTime()) {
    const hands = sampleHands(inference, rng).map((h) => h.map(indexOf));
    const start: SimStart = { ...base, hands };
    for (let i = 0; i < k; i++) {
      totals[i]![done] = rollout(start, ctx.legal[i]!, stats, fate);
      if (fate !== undefined) {
        const lw = laterWin[i]!;
        const ls = laterScore[i]!;
        for (const c of mine) {
          if (fate.won[c] === 0) continue;
          lw[c]!++;
          ls[c]! += fate.score[c]!;
        }
      }
      firsts[i]! += stats.score;
      if (!stats.won) continue;
      wins[i]!++;
      if (stats.score < 0) pens[i]!++;
      if (stats.added > 0) adds[i]!++;
      if (stats.dumpSeat >= 0) dumps[i]![stats.dumpSeat]!++;
    }
    done++;
  }
  const d = Math.max(1, done);
  const share = (rows: Float64Array[]) => rows.map((row) => row.map((x) => x / d));
  return {
    n: done,
    totals,
    mean: totals.map((t) => {
      let sum = 0;
      for (let i = 0; i < done; i++) sum += t[i]!;
      return sum / d;
    }),
    win: Array.from(wins, (x) => x / d),
    penalty: Array.from(pens, (x) => x / d),
    added: Array.from(adds, (x) => x / d),
    dumps: dumps.map((row) => row.map((x) => x / d)),
    firstScore: Array.from(firsts, (x) => x / d),
    laterWin: share(laterWin),
    laterScore: share(laterScore),
  };
}

/** En yüksek beklenen puan; tam eşitlikte Zor'un sezgisel seçimi. */
function evBestClass(sim: ClassSim, natural: readonly number[]): number {
  let ev = 0;
  for (let i = 1; i < sim.mean.length; i++) {
    const d = sim.mean[i]! - sim.mean[ev]!;
    if (d > 1e-9 || (Math.abs(d) <= 1e-9 && natural[i]! > natural[ev]!)) ev = i;
  }
  return ev;
}

/**
 * Eşitlikte amaca uyan seçenek: en yüksek beklenen puanlı seçenek (`ev`) amaca ters düşüyorsa, amaca
 * uyan ve ondan en çok eşitlik payı kadar geride kalan seçeneklerin en iyisi; yoksa -1.
 * `unit` kontratın birim puanıdır (payın üst sınırı için).
 */
export function aimAlternative(
  sim: Pick<ClassSim, "n" | "totals" | "mean" | "win" | "penalty">,
  ev: number,
  aim: Aim | null,
  unit: number,
  z: number = AIM_Z,
): number {
  if (aim === null || !againstAim(aim, sim.win[ev]!, sim.penalty[ev]!)) return -1;
  let alt = -1;
  for (let i = 0; i < sim.mean.length; i++) {
    if (i === ev || !fitsAim(aim, sim.win[i]!, sim.penalty[i]!)) continue;
    const margin = Math.min(AIM_CAP * Math.abs(unit), Math.max(AIM_FLOOR, z * pairNoise(sim.totals[ev]!, sim.totals[i]!, sim.n)));
    if (sim.mean[ev]! - sim.mean[i]! > margin) continue;
    if (alt < 0 || sim.mean[i]! > sim.mean[alt]!) alt = i;
  }
  return alt;
}

/** Kart kararı (Ekstra zor'un hamlesi ve Koçun önerisi). `legal` boş olamaz. */
export function decideCard(view: PlayerView, legal: readonly CardId[], rng: () => number, options: EvalOptions): CardDecision {
  if (legal.length === 0) throw new Error("Yasal kart yok");
  if (view.contract === null) throw new Error("Kontrat seçilmeden kart oynanamaz");
  const inference = infer(view);
  const koz = view.contract === "koz";
  const classes: CardClass[] = cardClasses(view, legal).map((cards) => ({ cards, card: koz ? cards[0]! : cards[cards.length - 1]! }));
  const sim = simulateClasses(
    view,
    classes.map((c) => c.card),
    rng,
    options,
    inference,
  );
  const scores = scoreCards(contextFromView(view, legal), countingKnowledge(inference));
  const scoreOf = new Map(legal.map((c, i) => [c, scores[i]!]));
  const natural = classes.map((cls) => Math.max(...cls.cards.map((c) => scoreOf.get(c)!)));
  const evBest = evBestClass(sim, natural);
  const aim = aimOf(view);
  const unit = view.rules.scores[view.contract];
  const alt = options.aimTieBreak === false ? -1 : aimAlternative(sim, evBest, aim, unit, options.aimZ ?? AIM_Z);
  return { inference, classes, sim, natural, evBest, choice: alt >= 0 ? alt : evBest, aim };
}
