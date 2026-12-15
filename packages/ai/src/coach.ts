/**
 * Koç (docs/AI.md §3): insan oyuncunun görüşünden (`PlayerView`) yasal kartları Ekstra zor gibi
 * değerlendirir (çıkarımlara uyan örneklenmiş dağıtımlar, el sonuna kadar simülasyon), derecelendirir
 * ve gerekçeleri kod olarak verir. Metinler arayüzde, Türkçe şablonlardan üretilir
 * (`apps/web/src/i18n/tr.ts` → `coach`). Bilgi sınırı yapay zekâ ile aynı: yalnız görüş ve çıkarımlar.
 *
 * Öneriyi sağlamlaştıran kurallar (docs/AI.md "Koç: öneri kalitesi"):
 * - Eş kartlar (aynı renk, aralarında rakiplerde kart yok, ceza durumu aynı, yerdeki eli ikisi de
 *   alıyor ya da almıyor) tek seçenektir.
 * - Bütün seçenekler aynı örneklerle denenir ve her farkın örnekleme gürültüsü (eşli standart hata)
 *   hesaplanır. Öneri en yüksek beklenen puandır; farkı gürültü içinde kalan seçenekler "İyi" olur.
 * - Bir seçenek ancak kaybı gürültüden belirgin büyükse Zayıf ya da Riskli olur.
 * - Önerilen kartın gerekçelerinde onu kötüleyen cümle olmaz. Sezgiye ters önerilerde hesabın
 *   karşılaştırması (beklenen puan) başa gelir.
 *
 * Bütün çıktı düz JSON'dur: Web Worker'dan gelir, oturum kaydına girer.
 */
import {
  PENALTY_CARD_COUNT,
  SEATS,
  SUITS,
  handTotal,
  isPenalty,
  isPenaltyCard,
  rankOf,
  suitOf,
  trickWinner,
  type CardId,
  type ContractKind,
  type PlayerView,
  type Seat,
  type Suit,
  type TrickPlay,
} from "@king/engine/view";
import { CARD_COUNT, indexOf, suitIndex } from "./cardIndex.js";
import { strategicAdjustment } from "./contractChoice.js";
import { scoreCards } from "./heuristics.js";
import { infer, type Inference, type InferenceFact, type InferenceReason } from "./inference.js";
import { contextFromView, countingKnowledge } from "./knowledge.js";
import type { ContractChoice } from "./policy.js";
import { sampleHands } from "./sample.js";
import { rollout, type FirstTrickStats, type SimStart } from "./simulate.js";

/** Seçeneğin derecesi: En iyi · İyi · Zayıf · Riskli. */
export type Rating = "best" | "good" | "weak" | "risky";

/**
 * Gerekçe kodları. Her biri arayüzde bir Türkçe şablona karşılık gelir; parametreler düz değerdir.
 * `chance` 0–100 arası tam sayıdır (yüzde). Puanlar (`expected`, `fair`) tam sayıdır.
 */
export type Reason =
  /** Oynanabilecek tek kart. */
  | { readonly code: "FORCED"; readonly card: CardId }
  /** Oynanabilecek kartların hepsi eş: hangisi oynansa sonuç aynı. */
  | { readonly code: "ALL_EQUIVALENT"; readonly card: CardId }
  /** Rengi izliyor ama yerdeki en büyük kartı geçmiyor. */
  | { readonly code: "WONT_WIN_TRICK"; readonly card: CardId; readonly highest: CardId }
  /** Yerdekini geçiyor ama sonra oynayanlar büyük olasılıkla geçer. */
  | { readonly code: "OVERTAKEN"; readonly card: CardId; readonly chance: number }
  /** Eli alır: kesin (`certain`: kimse geçemez) ya da çok büyük olasılıkla. */
  | { readonly code: "WINS_TRICK"; readonly card: CardId; readonly certain: boolean; readonly chance: number }
  /** Eli alabilir (olasılık). */
  | { readonly code: "MAY_WIN_TRICK"; readonly card: CardId; readonly chance: number }
  /** Eli alırsa yerdeki cezalı kartları yer (`count`: kendi kartıyla birlikte; `own`: kendi kartı da cezalı). */
  | { readonly code: "TAKES_PENALTY"; readonly card: CardId; readonly count: number; readonly contract: ContractKind; readonly own: boolean }
  /** Eli alırsa sonra oynayanlardan ceza gelebilir (olasılık; kim atacağı belli değil). */
  | { readonly code: "PENALTY_RISK"; readonly card: CardId; readonly chance: number; readonly contract: ContractKind }
  /** Sonra oynayan oyuncu rengi yoksa ceza kartı atabilir; eli alan yer. */
  | {
      readonly code: "NEXT_PLAYER_MAY_DUMP";
      readonly seat: Seat;
      readonly suit: Suit;
      readonly contract: ContractKind;
      /** Oyuncunun o renkte kartı olmadığı biliniyor. */
      readonly known: boolean;
      /** Renk yokken ceza kartı atmak zorunlu (`mustDiscardPenaltyWhenVoid`). */
      readonly forced: boolean;
      /** Bu kartla eli alıp atılan cezayı yeme olasılığı. */
      readonly chance: number;
    }
  /** Önerilen kart eli almıyor: sonra oynayanın atabileceği ceza ona gelmez. */
  | {
      readonly code: "DUMP_AVOIDED";
      readonly seat: Seat;
      readonly suit: Suit;
      readonly contract: ContractKind;
      readonly known: boolean;
      readonly forced: boolean;
    }
  /** Bu eli almanın cezası yok ya da ceza gelmesi zor (`chance`: ceza olasılığı; `lead`: açılış). */
  | { readonly code: "CLEAN_TRICK"; readonly contract: ContractKind; readonly chance: number; readonly lead: boolean }
  /** Eli almadan (ya da cezasız bir elde) büyük kartını eritir. */
  | { readonly code: "SHED_HIGH_CARD"; readonly card: CardId }
  /** Ceza oyunu: bu renkte bu kartı verir, küçük kartları sonraki ellerde kaçış için kalır. */
  | { readonly code: "KEEPS_LOW_CARDS"; readonly card: CardId }
  /** Daha büyük kartı elinde kalır (`keptPenalty`: kalan kart cezalı). */
  | { readonly code: "KEEPS_HIGH_CARD"; readonly card: CardId; readonly kept: CardId; readonly keptPenalty: boolean }
  /** En küçük kaçış kartını gereksiz harcar. */
  | { readonly code: "WASTES_LOW_CARD"; readonly card: CardId }
  /** Koz: eli alamıyor; en küçüğünü verir, büyükleri saklar. */
  | { readonly code: "SAVES_HIGH_CARD"; readonly card: CardId }
  /** Koz: el alabilecek kartı boşa harcar (`lower`: yeterli olan küçük kart). */
  | { readonly code: "WASTES_HIGH_CARD"; readonly card: CardId; readonly lower: CardId | null }
  /** Koz: eli alabilen en küçük kartla alır. */
  | { readonly code: "CHEAPEST_WIN"; readonly card: CardId }
  /** Koz: daha küçük bir kart da eli alırdı. */
  | { readonly code: "OVERKILL"; readonly card: CardId; readonly lower: CardId }
  /** Rengi yok: ceza kartını başkasına atar. */
  | { readonly code: "DUMPS_PENALTY"; readonly card: CardId }
  /** Rengi yok: başka renkten kart atar. */
  | { readonly code: "DISCARDS"; readonly card: CardId }
  /** Koz: rengi yok, kozla keser. */
  | { readonly code: "RUFFS"; readonly card: CardId }
  /** Koz: koz açarak rakiplerin kozunu çeker. */
  | { readonly code: "DRAWS_TRUMPS"; readonly card: CardId }
  /** Açılış: eli büyük olasılıkla almaz. */
  | { readonly code: "LEAD_SAFE"; readonly card: CardId; readonly chance: number }
  /** Açılış: eli büyük olasılıkla alır. */
  | { readonly code: "LEAD_WINS"; readonly card: CardId; readonly chance: number }
  /** Hesabın özeti: bu kartla bu andan el sonuna beklenen puan ve en yakın farklı seçenek. */
  | {
      readonly code: "EXPECTED";
      readonly contract: ContractKind;
      readonly expected: number;
      readonly alt: CardId | null;
      readonly altExpected: number | null;
      /** Fark küçük (gürültü içinde ya da `good` eşiğinden az): o seçenek de iyi. */
      readonly close: boolean;
    }
  /**
   * Çıkarım: oyuncuda o renk yok. Kanıt: `trickIndex`. elde attığı `card`; `why: "counted"` ise
   * tek bir hamleden değil, oynanan kartlardan anlaşılır (`card` null).
   */
  | {
      readonly code: "PLAYER_VOID";
      readonly seat: Seat;
      readonly suit: Suit;
      readonly card: CardId | null;
      readonly trickIndex: number;
      readonly why: InferenceReason | "counted";
    }
  /** Kontrat: koz rengi güçlü (uzunluk ve büyük kartlar). */
  | { readonly code: "TRUMP_STRONG"; readonly suit: Suit; readonly length: number; readonly honors: readonly CardId[] }
  /** Kontrat: bu elle beklenen puan ve ortalama bir eldeki pay. */
  | { readonly code: "CONTRACT_VALUE"; readonly contract: ContractKind; readonly trump: Suit | null; readonly expected: number; readonly fair: number }
  /** Kontrat: fark küçük, bu seçenek de iyi. */
  | { readonly code: "CLOSE_CONTRACT"; readonly contract: ContractKind; readonly trump: Suit | null };

export type ReasonCode = Reason["code"];

export interface CardOption {
  /** Gösterilen kart (önerilen seçenekte önerilen kart). */
  readonly card: CardId;
  /** Aynı etkiyi yapan diğer yasal kartlar (eş kartlar); onları oynamak da aynıdır. */
  readonly equivalents: readonly CardId[];
  readonly rating: Rating;
  /** Bu andan el sonuna beklenen puan (ceza oyunlarında negatif). */
  readonly expected: number;
  /** Önerilen seçeneğe göre beklenen kayıp (≥ 0). */
  readonly loss: number;
  /** Yerdeki eli alma olasılığı (0–1). */
  readonly winChance: number;
  /** Yerdeki elden ceza alma olasılığı (0–1). */
  readonly penaltyChance: number;
  readonly reasons: readonly Reason[];
}

export interface CardAdvice {
  readonly kind: "card";
  readonly best: CardId;
  /** Önerilen başta, sonra beklenen puana göre sıralı. Eş kartlar tek seçenektir. */
  readonly options: readonly CardOption[];
  /** Duruma dair çıkarımlar (örn. "Zeynep'te ♣ yok"). */
  readonly facts: readonly Reason[];
  /** Hesapta kullanılan örnek sayısı. */
  readonly samples: number;
}

export interface ContractOption extends ContractChoice {
  readonly rating: Rating;
  /** Beklenen puan − adil pay (+ stratejik düzeltme). */
  readonly advantage: number;
  /** Bu elle beklenen puan. */
  readonly expected: number;
  readonly loss: number;
}

export interface ContractAdvice {
  readonly kind: "contract";
  readonly best: ContractChoice;
  readonly options: readonly ContractOption[];
  readonly reasons: readonly Reason[];
  readonly samples: number;
}

export type Advice = CardAdvice | ContractAdvice;

/** Derece eşikleri (docs/AI.md §3; ayarlanabilir). */
export interface RatingThresholds {
  /** Kayıp bu kadar ya da azsa "İyi". */
  readonly good: number;
  /** Kayıp bu kadar ya da azsa "Zayıf", fazlası "Riskli". */
  readonly weak: number;
  /** Önerilenden belirgin kötü bir seçenekte ceza alma olasılığı bunu geçerse "Riskli". */
  readonly riskyPenaltyChance: number;
  /** Fark ancak örnekleme gürültüsünün (eşli standart hata) bu katından büyükse belirgin sayılır. */
  readonly z: number;
}

export const DEFAULT_THRESHOLDS: RatingThresholds = { good: 5, weak: 30, riskyPenaltyChance: 0.4, z: 2 };

export interface CoachOptions {
  readonly samples: number;
  readonly selectionSamples: number;
  /** Güvenlik süresi (ms); 0: sınırsız. */
  readonly timeBudgetMs: number;
  readonly thresholds: RatingThresholds;
  readonly now?: () => number;
}

export const DEFAULT_COACH_OPTIONS: CoachOptions = {
  samples: 400,
  selectionSamples: 160,
  timeBudgetMs: 1000,
  thresholds: DEFAULT_THRESHOLDS,
};

/** Süre dolsa da en az bu kadar örnek alınır (gürültü hesabı için). */
const MIN_SAMPLES = 16;
/** Açılış gerekçeleri: bunun altı "almaz", üstü "alır". */
const LOW_CHANCE = 0.2;
const HIGH_CHANCE = 0.8;
/** Bu olasılıkların dışında "kesin gibi" sayılır. */
const NEVER = 0.03;
const SURE = 0.97;
/** Ceza uyarıları bu olasılıktan sonra verilir. */
const WARN = 0.03;
/** "Riskli" için seçeneğin ceza olasılığı önerileninkini en az bu kadar geçmeli. */
const RISKY_PENALTY_MARGIN = 0.25;
const JACK = 11;
const QUEEN = 12;

export interface RateInput {
  /** Önerilen seçeneğe göre beklenen kayıp (≥ 0). */
  readonly loss: number;
  /** Kaybın örnekleme gürültüsü (eşli farkın standart hatası); 0: kesin. */
  readonly noise: number;
  /** Bu seçenekle yerdeki elden ceza yeme olasılığı. */
  readonly penaltyChance: number;
  /** Önerilen seçenekle yerdeki elden ceza yeme olasılığı. */
  readonly bestPenaltyChance: number;
}

/**
 * Derece: önerilen her zaman "best". Kayıp küçükse ya da gürültü içindeyse "İyi"; belirgin kayıp
 * eşiğe göre "Zayıf" ya da "Riskli". Ceza olasılığı yüksek seçenek, önerilenden belirgin daha
 * tehlikeliyse "Riskli" olur (önerilen de cezayı yiyorsa diğerleri yalnız bu yüzden Riskli olmaz).
 */
export function rate(input: RateInput, isBest: boolean, t: RatingThresholds = DEFAULT_THRESHOLDS): Rating {
  if (isBest) return "best";
  const { loss, noise } = input;
  if (loss <= t.good || loss <= t.z * noise) return "good";
  if (loss > t.weak) return "risky";
  if (input.penaltyChance > t.riskyPenaltyChance && input.penaltyChance - input.bestPenaltyChance >= RISKY_PENALTY_MARGIN) return "risky";
  return "weak";
}

const pct = (x: number) => Math.round(x * 100);
const round1 = (x: number) => Math.round(x * 10) / 10;

/** Eşli farkın standart hatası (aynı örneklerle denenen iki seçenek). */
function pairNoise(a: Float64Array, b: Float64Array, n: number): number {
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

/** Bakan oyuncudan sonra bu elde oynayacak koltuklar. */
function laterSeats(view: PlayerView): Seat[] {
  const step = view.rules.direction === "ccw" ? 1 : 3;
  const out: Seat[] = [];
  let s = view.seat;
  for (let i = view.currentTrick.plays.length + 1; i < 4; i++) {
    s = ((s + step) % 4) as Seat;
    out.push(s);
  }
  return out;
}

/** Çıkarım, rengin oyuncuda olmadığını tek başına kanıtlıyor mu. */
function proves(fact: InferenceFact, suit: Suit): boolean {
  return fact.voidSuits.includes(suit);
}

/** Her rakip için bilinen renk yoklukları ve kanıtları. */
export function voidFacts(inference: Inference): Reason[] {
  const facts: Reason[] = [];
  for (const seat of SEATS) {
    if (seat === inference.seat) continue;
    for (const suit of inference.voids[seat]) {
      const evidence = inference.facts.find((f) => f.seat === seat && proves(f, suit));
      if (evidence === undefined) {
        facts.push({ code: "PLAYER_VOID", seat, suit, card: null, trickIndex: -1, why: "counted" });
      } else {
        facts.push({ code: "PLAYER_VOID", seat, suit, card: evidence.card, trickIndex: evidence.trickIndex, why: evidence.reason });
      }
    }
  }
  return facts;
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

interface CardClass {
  /** Eş kartlar, küçükten büyüğe. */
  readonly cards: readonly CardId[];
  /** Gösterilen kart: kozda en küçüğü (büyükler saklanır), cezalarda en büyüğü (büyükler erir). */
  readonly card: CardId;
}

interface ClassSim {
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
}

function simulateClasses(view: PlayerView, reps: readonly CardId[], rng: () => number, options: CoachOptions, inference: Inference): ClassSim {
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
  const cap = Math.max(MIN_SAMPLES, options.samples);
  const totals = reps.map(() => new Float64Array(cap));
  const wins = new Float64Array(k);
  const pens = new Float64Array(k);
  const adds = new Float64Array(k);
  const dumps = reps.map(() => [0, 0, 0, 0]);
  const stats: FirstTrickStats = { won: false, score: 0, added: 0, dumpSeat: -1 };
  let done = 0;
  const outOfTime = () => options.timeBudgetMs > 0 && done >= MIN_SAMPLES && now() - started > options.timeBudgetMs;
  while (done < cap && !outOfTime()) {
    const hands = sampleHands(inference, rng).map((h) => h.map(indexOf));
    const start: SimStart = { ...base, hands };
    for (let i = 0; i < k; i++) {
      totals[i]![done] = rollout(start, ctx.legal[i]!, stats);
      if (!stats.won) continue;
      wins[i]!++;
      if (stats.score < 0) pens[i]!++;
      if (stats.added > 0) adds[i]!++;
      if (stats.dumpSeat >= 0) dumps[i]![stats.dumpSeat]!++;
    }
    done++;
  }
  const d = Math.max(1, done);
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
  };
}

/**
 * Önerilecek seçenek: en yüksek beklenen puan (tam eşitlikte Zor'un sezgisel seçimi). Gürültü içindeki
 * farklarda bile en yüksek ortalama seçilir: eşli güç karşılaştırmasında "eşitse güvenli/alışılmış
 * kart" kuralı el başına belirgin puan kaybettirdi (docs/AI.md "Koç: öneri kalitesi").
 */
function chooseClass(sim: ClassSim, natural: readonly number[]): number {
  let ev = 0;
  for (let i = 1; i < sim.mean.length; i++) {
    const d = sim.mean[i]! - sim.mean[ev]!;
    if (d > 1e-9 || (Math.abs(d) <= 1e-9 && natural[i]! > natural[ev]!)) ev = i;
  }
  return ev;
}

/** Gerekçe yazımı için masanın durumu. */
interface Situation {
  readonly view: PlayerView;
  readonly inference: Inference;
  readonly contract: ContractKind;
  readonly trump: Suit | null;
  readonly koz: boolean;
  /** Kupa, Kız, Erkek, Rıfkı: cezalı kartı olan oyunlar. */
  readonly penaltyCards: boolean;
  readonly plays: readonly TrickPlay[];
  readonly led: Suit | null;
  /** Yerde eli alan kart. */
  readonly highest: CardId | null;
  readonly later: readonly Seat[];
  /** Rakiplerin elinde olabilecek kartlar. */
  readonly unknown: ReadonlySet<CardId>;
}

function situation(view: PlayerView, inference: Inference): Situation {
  const contract = view.contract!;
  const plays = view.currentTrick.plays;
  const winner = plays.length > 0 ? trickWinner(plays, view.trump) : null;
  return {
    view,
    inference,
    contract,
    trump: view.trump,
    koz: contract === "koz",
    penaltyCards: contract === "kupa" || contract === "kiz" || contract === "erkek" || contract === "rifki",
    plays,
    led: plays.length > 0 ? suitOf(plays[0]!.card) : null,
    highest: winner === null ? null : plays.find((p) => p.seat === winner)!.card,
    later: laterSeats(view),
    unknown: new Set(inference.unknown),
  };
}

/** Oyuncunun elinde `suit` hiç olmayabilir mi (çıkarımlara göre). */
function mayBeVoid(sit: Situation, seat: Seat, suit: Suit): boolean {
  const inf = sit.inference;
  if (inf.voids[seat].includes(suit)) return true;
  if (inf.certain[seat].some((c) => suitOf(c) === suit)) return false;
  return inf.possible[seat].filter((c) => suitOf(c) !== suit).length >= inf.counts[seat];
}

/** Sonra oynayan bir oyuncu bu kartı geçebilir mi (yalnız çıkarımlarla; olabilirlik). */
function couldBeat(sit: Situation, seat: Seat, card: CardId): boolean {
  const led = sit.led ?? suitOf(card);
  const suit = suitOf(card);
  const poss = sit.inference.possible[seat];
  const higher = poss.some((c) => suitOf(c) === suit && rankOf(c) > rankOf(card));
  if (higher && (suit === led || mayBeVoid(sit, seat, led))) return true;
  if (sit.koz && sit.trump !== null && suit !== sit.trump && mayBeVoid(sit, seat, led)) {
    if (poss.some((c) => suitOf(c) === sit.trump)) return true;
  }
  return false;
}

function certainWin(sit: Situation, card: CardId): boolean {
  if (sit.highest !== null && !beats(card, sit.highest, sit.trump)) return false;
  return !sit.later.some((s) => couldBeat(sit, s, card));
}

/** Rengin rakiplerde daha büyük kartı var mı. */
function liveHigher(sit: Situation, card: CardId): boolean {
  for (let r = rankOf(card) + 1; r <= 14; r++) if (sit.unknown.has(`${suitOf(card)}${r}` as CardId)) return true;
  return false;
}

function liveLower(sit: Situation, card: CardId): boolean {
  for (let r = 2; r < rankOf(card); r++) if (sit.unknown.has(`${suitOf(card)}${r}` as CardId)) return true;
  return false;
}

/** Ceza oyununda "büyük" kart: vale ve üstü ya da rengin en büyüğü (altında rakip kartı varken). */
function isHigh(sit: Situation, card: CardId): boolean {
  return rankOf(card) >= JACK || (!liveHigher(sit, card) && liveLower(sit, card));
}

/** Kozda ileride el alabilecek kart: rengin en büyüğü olan kız ve üstü. */
function isBossHonor(sit: Situation, card: CardId): boolean {
  return rankOf(card) >= QUEEN && !liveHigher(sit, card);
}

/** Seçeneğin, önerilenin yanında "kötü" sayılan gerekçeleri (önerilen kartta yazılmaz). */
const NEGATIVE: ReadonlySet<ReasonCode> = new Set<ReasonCode>(["KEEPS_HIGH_CARD", "WASTES_LOW_CARD", "WASTES_HIGH_CARD", "OVERKILL"]);

/** Kart önerisi. `legal` motorun yasal kartlarıdır (boş olamaz). */
export function adviseCard(
  view: PlayerView,
  legal: readonly CardId[],
  rng: () => number,
  options: CoachOptions = DEFAULT_COACH_OPTIONS,
): CardAdvice {
  if (legal.length === 0) throw new Error("Yasal kart yok");
  if (view.contract === null) throw new Error("Kontrat seçilmeden kart önerilmez");
  const inference = infer(view);
  const facts = voidFacts(inference);
  if (legal.length === 1) {
    const card = legal[0]!;
    return {
      kind: "card",
      best: card,
      options: [{ card, equivalents: [], rating: "best", expected: 0, loss: 0, winChance: 0, penaltyChance: 0, reasons: [{ code: "FORCED", card }] }],
      facts,
      samples: 0,
    };
  }

  const koz = view.contract === "koz";
  const classes: CardClass[] = cardClasses(view, legal).map((cards) => ({ cards, card: koz ? cards[0]! : cards[cards.length - 1]! }));
  const sim = simulateClasses(
    view,
    classes.map((c) => c.card),
    rng,
    options,
    inference,
  );
  const t = options.thresholds;

  // Alışılmış hamle: Zor'un sezgisel puanı (eş kartların en iyisi).
  const scores = scoreCards(contextFromView(view, legal), countingKnowledge(inference));
  const scoreOf = new Map(legal.map((c, i) => [c, scores[i]!]));
  const natural = classes.map((cls) => Math.max(...cls.cards.map((c) => scoreOf.get(c)!)));
  const rec = chooseClass(sim, natural);

  const noise = classes.map((_, i) => (i === rec ? 0 : pairNoise(sim.totals[rec]!, sim.totals[i]!, sim.n)));
  const losses = classes.map((_, i) => Math.max(0, sim.mean[rec]! - sim.mean[i]!));
  const ratings = classes.map((_, i) =>
    rate({ loss: losses[i]!, noise: noise[i]!, penaltyChance: sim.penalty[i]!, bestPenaltyChance: sim.penalty[rec]! }, i === rec, t),
  );

  const sit = situation(view, inference);
  const reasons = classes.map((_, i) => classReasons(sit, classes, sim, i, rec));
  reasons[rec] = recommendedReasons(sit, classes, sim, rec, reasons, ratings);

  const cardOptions: CardOption[] = classes.map((cls, i) => ({
    card: cls.card,
    equivalents: cls.cards.filter((c) => c !== cls.card),
    rating: ratings[i]!,
    expected: round1(sim.mean[i]!),
    loss: round1(losses[i]!),
    winChance: Math.round(sim.win[i]! * 1000) / 1000,
    penaltyChance: Math.round(sim.penalty[i]! * 1000) / 1000,
    reasons: reasons[i]!,
  }));
  const best = classes[rec]!.card;
  cardOptions.sort((a, b) => (a.card === best ? -1 : b.card === best ? 1 : b.expected - a.expected));
  return { kind: "card", best, options: cardOptions, facts, samples: sim.n };
}

/** Bir seçeneğin olgu gerekçeleri (önerilen için kötüleyen gerekçeler yazılmaz). */
function classReasons(sit: Situation, classes: readonly CardClass[], sim: ClassSim, i: number, rec: number): Reason[] {
  const card = classes[i]!.card;
  const suit = suitOf(card);
  const win = sim.win[i]!;
  const reasons: Reason[] = [];

  if (sit.plays.length === 0) {
    if (sit.koz && suit === sit.trump) reasons.push({ code: "DRAWS_TRUMPS", card });
    if (win >= SURE && certainWin(sit, card)) reasons.push({ code: "WINS_TRICK", card, certain: true, chance: 100 });
    else if (win <= LOW_CHANCE) reasons.push({ code: "LEAD_SAFE", card, chance: pct(win) });
    else if (win >= HIGH_CHANCE) reasons.push({ code: "LEAD_WINS", card, chance: pct(win) });
    else reasons.push({ code: "MAY_WIN_TRICK", card, chance: pct(win) });
    if (!sit.koz && win >= NEVER) {
      reasons.push(...riskReasons(sit, sim, i, card));
      if (win >= HIGH_CHANCE && isHigh(sit, card) && sim.penalty[i]! < WARN) reasons.push({ code: "SHED_HIGH_CARD", card });
    }
    return withoutNegatives(reasons, i === rec);
  }

  const led = sit.led!;
  const highest = sit.highest!;
  const follows = suit === led;
  const winsNow = beats(card, highest, sit.trump);
  const certain = winsNow && certainWin(sit, card);
  const following = classes.filter((c) => suitOf(c.card) === led);
  const safe = following.filter((c) => !beats(c.card, highest, sit.trump));
  const winners = following.filter((c) => beats(c.card, highest, sit.trump));
  const above = (group: readonly CardClass[]) => group.filter((c) => rankOf(c.card) > rankOf(card));
  const below = (group: readonly CardClass[]) => group.filter((c) => rankOf(c.card) < rankOf(card));
  const winStatus = () => {
    if (win < NEVER) reasons.push({ code: "OVERTAKEN", card, chance: pct(win) });
    else if (certain) reasons.push({ code: "WINS_TRICK", card, certain: true, chance: 100 });
    else if (win >= SURE) reasons.push({ code: "WINS_TRICK", card, certain: false, chance: pct(win) });
    else reasons.push({ code: "MAY_WIN_TRICK", card, chance: pct(win) });
  };

  if (!follows) {
    if (sit.koz && suit === sit.trump) {
      if (winsNow) {
        reasons.push({ code: "RUFFS", card });
        winStatus();
        cheapestWin(sit, classes, sim, i, classes.filter((c) => suitOf(c.card) === sit.trump && beats(c.card, highest, sit.trump)), reasons);
      } else {
        // Yerde daha büyük koz var: kozlamak eli almaz.
        reasons.push({ code: "WONT_WIN_TRICK", card, highest });
      }
    } else {
      const recCard = classes[rec]!.card;
      if (!sit.koz && isPenaltyCard(sit.contract, card)) reasons.push({ code: "DUMPS_PENALTY", card });
      else if (!sit.koz && isHigh(sit, card)) reasons.push({ code: "SHED_HIGH_CARD", card });
      else reasons.push({ code: "DISCARDS", card });
      if (sit.koz && isBossHonor(sit, card)) reasons.push({ code: "WASTES_HIGH_CARD", card, lower: null });
      // Öneri, tutması daha tehlikeli bir kartı atıyor: cezalı kart ya da (bu kart büyük değilken) büyük kart.
      const recDiscards = suitOf(recCard) !== led && !(sit.koz && suitOf(recCard) === sit.trump);
      const recWorse = isPenaltyCard(sit.contract, recCard) || (isHigh(sit, recCard) && !isHigh(sit, card));
      if (!sit.koz && i !== rec && recDiscards && recWorse && !isPenaltyCard(sit.contract, card)) {
        reasons.push({ code: "KEEPS_HIGH_CARD", card, kept: recCard, keptPenalty: isPenaltyCard(sit.contract, recCard) });
      }
    }
    return withoutNegatives(reasons, i === rec);
  }

  if (!winsNow) {
    reasons.push({ code: "WONT_WIN_TRICK", card, highest });
    const higher = above(safe);
    const lower = below(safe);
    if (sit.koz) {
      // Kozda "büyük": vale ve üstü ya da rengin en büyüğü olan kız ve üstü (ileride el alabilir).
      const big = (c: CardId) => rankOf(c) >= JACK || isBossHonor(sit, c);
      if (lower.length === 0 && higher.some((c) => big(c.card))) reasons.push({ code: "SAVES_HIGH_CARD", card });
      else if (lower.length > 0 && big(card)) reasons.push({ code: "WASTES_HIGH_CARD", card, lower: lower[0]!.card });
    } else if (higher.length === 0 && lower.length > 0) {
      reasons.push(isHigh(sit, card) ? { code: "SHED_HIGH_CARD", card } : { code: "KEEPS_LOW_CARDS", card });
    } else if (higher.length > 0) {
      const kept = higher[higher.length - 1]!.card;
      if (lower.length === 0 && liveHigher(sit, card)) reasons.push({ code: "WASTES_LOW_CARD", card });
      else reasons.push({ code: "KEEPS_HIGH_CARD", card, kept, keptPenalty: isPenaltyCard(sit.contract, kept) });
    }
    return withoutNegatives(reasons, i === rec);
  }

  winStatus();
  if (sit.koz) {
    cheapestWin(sit, classes, sim, i, winners, reasons);
  } else {
    if (win >= NEVER) reasons.push(...riskReasons(sit, sim, i, card));
    // Rengin en büyük kartı büyükse ve ceza riski düşükse onu eritmek bir gerekçedir. Son oynayan
    // için bütün büyük kartlar eli alır: en büyüğü erir, küçükleri kalır.
    if (above(following).length === 0 && isHigh(sit, card) && sim.penalty[i]! < LOW_CHANCE) {
      reasons.push({ code: "SHED_HIGH_CARD", card });
    } else if (sit.later.length === 0) {
      const higher = above(winners);
      if (higher.length === 0 && below(winners).length > 0) {
        reasons.push(isHigh(sit, card) ? { code: "SHED_HIGH_CARD", card } : { code: "KEEPS_LOW_CARDS", card });
      } else if (higher.length > 0) {
        const kept = higher[higher.length - 1]!.card;
        reasons.push({ code: "KEEPS_HIGH_CARD", card, kept, keptPenalty: isPenaltyCard(sit.contract, kept) });
      }
    }
  }
  return withoutNegatives(reasons, i === rec);
}

/** Koz: eli alan kartlar arasında en küçük yeterli kart ve gereksiz büyük kart. */
function cheapestWin(sit: Situation, classes: readonly CardClass[], sim: ClassSim, i: number, group: readonly CardClass[], reasons: Reason[]): void {
  const card = classes[i]!.card;
  if (sim.win[i]! < SURE) return;
  const sure = group.filter((c) => sim.win[classes.indexOf(c)]! >= SURE && rankOf(c.card) < rankOf(card));
  const higher = group.filter((c) => rankOf(c.card) > rankOf(card));
  if (sure.length > 0) reasons.push({ code: "OVERKILL", card, lower: sure[0]!.card });
  else if (higher.length > 0 && sit.highest !== null) reasons.push({ code: "CHEAPEST_WIN", card });
}

/** Ceza oyununda eli alırsa ne yer: yerdeki cezalar, sonra gelenlerin atacakları, ya da temiz el. */
function riskReasons(sit: Situation, sim: ClassSim, i: number, card: CardId): Reason[] {
  const out: Reason[] = [];
  const win = sim.win[i]!;
  const contract = sit.contract;
  if (contract === "sonIki") {
    if (sit.view.trickHistory.length < 11 && win >= 0.5) out.push({ code: "CLEAN_TRICK", contract, chance: 0, lead: sit.plays.length === 0 });
    return out;
  }
  if (!sit.penaltyCards) return out;
  const ownPenalty = isPenaltyCard(contract, card);
  const onTable = sit.plays.filter((p) => isPenaltyCard(contract, p.card)).length + (ownPenalty ? 1 : 0);
  if (onTable > 0 && PENALTY_CARD_COUNT[contract as keyof typeof PENALTY_CARD_COUNT] !== undefined) {
    out.push({ code: "TAKES_PENALTY", card, count: onTable, contract, own: ownPenalty });
  }
  const added = sim.added[i]!;
  if (added >= WARN) {
    const row = sim.dumps[i]!;
    let seat: Seat | null = null;
    for (const s of sit.later) if (row[s]! >= WARN && (seat === null || row[s]! > row[seat]!)) seat = s;
    const suit = sit.led ?? suitOf(card);
    if (seat !== null) {
      out.push({
        code: "NEXT_PLAYER_MAY_DUMP",
        seat,
        suit,
        contract,
        known: sit.inference.voids[seat].includes(suit),
        forced: sit.view.rules.mustDiscardPenaltyWhenVoid,
        chance: pct(added),
      });
    } else {
      out.push({ code: "PENALTY_RISK", card, chance: pct(added), contract });
    }
  } else if (onTable === 0 && win >= 0.5) {
    out.push({ code: "CLEAN_TRICK", contract, chance: pct(sim.penalty[i]!), lead: sit.plays.length === 0 });
  }
  return out;
}

function withoutNegatives(reasons: Reason[], isRec: boolean): Reason[] {
  return isRec ? reasons.filter((r) => !NEGATIVE.has(r.code)) : reasons;
}

/**
 * Önerilen seçeneğin gerekçeleri: olgular + (eli almıyorsa) kaçtığı ceza + hesabın özeti.
 * Sezgiye ters önerilerde (cezalı oyunda eli almak, kozda eli bırakmak) başa açıklayan gerekçe gelir.
 */
function recommendedReasons(
  sit: Situation,
  classes: readonly CardClass[],
  sim: ClassSim,
  rec: number,
  all: readonly Reason[][],
  ratings: readonly Rating[],
): Reason[] {
  const out = [...all[rec]!];
  if (classes.length === 1) out.unshift({ code: "ALL_EQUIVALENT", card: classes[0]!.card });
  const win = sim.win[rec]!;
  // Eli almayan öneri: aynı rengi izleyen başka bir kartın ceza uyarısı onun gerekçesidir.
  if (!sit.koz && win < 0.5 && sit.plays.length > 0) {
    const warning = all
      .flatMap((r, i) => (i === rec ? [] : r))
      .find((r): r is Extract<Reason, { code: "NEXT_PLAYER_MAY_DUMP" }> => r.code === "NEXT_PLAYER_MAY_DUMP");
    if (warning) {
      out.push({ code: "DUMP_AVOIDED", seat: warning.seat, suit: warning.suit, contract: warning.contract, known: warning.known, forced: warning.forced });
    }
  }

  let alt = -1;
  for (let i = 0; i < classes.length; i++) if (i !== rec && (alt < 0 || sim.mean[i]! > sim.mean[alt]!)) alt = i;
  const expected: Reason = {
    code: "EXPECTED",
    contract: sit.contract,
    expected: Math.round(sim.mean[rec]!),
    alt: alt < 0 ? null : classes[alt]!.card,
    altExpected: alt < 0 ? null : Math.round(sim.mean[alt]!),
    close: alt >= 0 && ratings[alt] === "good",
  };

  const others = classes.map((_, i) => i).filter((i) => i !== rec);
  const counterIntuitive = sit.koz
    ? win < 0.5 && others.some((i) => sim.win[i]! >= 0.5)
    : win >= 0.5 && others.some((i) => sim.win[i]! < 0.5);
  if (!counterIntuitive) return [...out, expected];
  // Cezalı oyunda eli alıyorsa en iyi açıklama "ceza yok" ve "büyük kartı erir"; yoksa hesabın özeti.
  if (!sit.koz) {
    const isHead = (r: Reason) => r.code === "CLEAN_TRICK" || r.code === "SHED_HIGH_CARD";
    if (out.some(isHead)) return [...out.filter(isHead), ...out.filter((r) => !isHead(r)), expected];
  }
  return [expected, ...out];
}

/** Kontrat önerisi (Ekstra zor ile aynı hesap: örneklenmiş dağıtımlarla her seçeneği dener). */
export function adviseContract(
  view: PlayerView,
  legal: readonly ContractKind[],
  rng: () => number,
  options: CoachOptions = DEFAULT_COACH_OPTIONS,
): ContractAdvice {
  const choices = legal.flatMap((contract): ContractChoice[] =>
    contract === "koz" ? SUITS.map((trump) => ({ contract, trump })) : [{ contract, trump: null }],
  );
  if (choices.length === 0) throw new Error("Seçilecek kontrat yok");
  const now = options.now ?? Date.now;
  const started = now();
  const inference = infer(view);
  const noVoids = SEATS.map(() => [false, false, false, false]);
  const notPlayed = new Array<boolean>(CARD_COUNT).fill(false);
  const cap = Math.max(MIN_SAMPLES, options.selectionSamples);
  const totals = choices.map(() => new Float64Array(cap));
  let done = 0;
  const outOfTime = () => options.timeBudgetMs > 0 && done >= MIN_SAMPLES && now() - started > options.timeBudgetMs;
  while (done < cap && !outOfTime()) {
    const hands = sampleHands(inference, rng).map((h) => h.map(indexOf));
    choices.forEach((choice, i) => {
      const start: SimStart = {
        rules: view.rules,
        contract: choice.contract,
        trump: choice.trump === null ? -1 : suitIndex(choice.trump),
        me: view.seat,
        hands,
        trick: [],
        trickIndex: 0,
        trumpBroken: false,
        heartsBroken: false,
        played: notPlayed,
        voids: noVoids,
        penaltiesLeft: isPenalty(choice.contract) ? (PENALTY_CARD_COUNT[choice.contract] ?? 0) : 0,
      };
      totals[i]![done] = rollout(start, null);
    });
    done++;
  }
  const d = Math.max(1, done);
  const scored = choices.map((choice, i) => {
    let sum = 0;
    for (let s = 0; s < done; s++) sum += totals[i]![s]!;
    const expected = sum / d;
    const fair = handTotal(choice.contract, view.rules) / 4;
    return { choice, expected, fair, advantage: expected - fair + strategicAdjustment(choice.contract, view) };
  });
  let bestIndex = 0;
  scored.forEach((s, i) => {
    if (s.advantage > scored[bestIndex]!.advantage + 1e-9) bestIndex = i;
  });
  const best = scored[bestIndex]!;
  const t = options.thresholds;
  const rated = scored.map((s, i) => {
    const loss = Math.max(0, best.advantage - s.advantage);
    const noise = i === bestIndex ? 0 : pairNoise(totals[bestIndex]!, totals[i]!, done);
    return { s, loss, rating: rate({ loss, noise, penaltyChance: 0, bestPenaltyChance: 0 }, i === bestIndex, t) };
  });
  const contractOptions: ContractOption[] = rated
    .map(({ s, loss, rating }) => ({ ...s.choice, advantage: round1(s.advantage), expected: Math.round(s.expected), loss: round1(loss), rating }))
    .sort((a, b) => b.advantage - a.advantage);

  const reasons: Reason[] = [];
  const { contract, trump } = best.choice;
  if (contract === "koz" && trump !== null) {
    const ofSuit = view.hand.filter((c) => suitOf(c) === trump);
    reasons.push({ code: "TRUMP_STRONG", suit: trump, length: ofSuit.length, honors: ofSuit.filter((c) => rankOf(c) >= JACK) });
  }
  reasons.push({ code: "CONTRACT_VALUE", contract, trump, expected: Math.round(best.expected), fair: Math.round(best.fair) });
  const runnerUp = contractOptions.find((o) => o.rating !== "best");
  if (runnerUp !== undefined && runnerUp.rating === "good") reasons.push({ code: "CLOSE_CONTRACT", contract: runnerUp.contract, trump: runnerUp.trump });
  return { kind: "contract", best: best.choice, options: contractOptions, reasons, samples: done };
}
