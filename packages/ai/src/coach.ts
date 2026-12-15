/**
 * Koç (docs/AI.md §3): insan oyuncunun görüşünden (`PlayerView`) her yasal kartı Ekstra zor gibi
 * değerlendirir, derecelendirir ve gerekçeleri kod olarak verir. Metinler arayüzde, Türkçe
 * şablonlardan üretilir (`apps/web/src/i18n/tr.ts` → `coach`). Bilgi sınırı yapay zekâ ile aynı:
 * yalnız görüş ve ondan çıkan çıkarımlar.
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
} from "@king/engine/view";
import { CARD_COUNT, ID_OF, indexOf, suitIndex } from "./cardIndex.js";
import { strategicAdjustment } from "./contractChoice.js";
import { heuristicCard } from "./heuristics.js";
import { infer, type Inference, type InferenceReason } from "./inference.js";
import { contextFromView, countingKnowledge } from "./knowledge.js";
import type { ContractChoice } from "./policy.js";
import { sampleHands } from "./sample.js";
import { rollout, type FirstTrickStats, type SimStart } from "./simulate.js";

/** Seçeneğin derecesi: En iyi · İyi · Zayıf · Riskli. */
export type Rating = "best" | "good" | "weak" | "risky";

/**
 * Gerekçe kodları. Her biri arayüzde bir Türkçe şablona karşılık gelir; parametreler düz değerdir.
 * `chance` 0–100 arası tam sayıdır (yüzde).
 */
export type Reason =
  /** Oynanabilecek tek kart. */
  | { readonly code: "FORCED"; readonly card: CardId }
  /** Rengi izliyor ama yerdeki en büyük kartı geçmiyor. */
  | { readonly code: "WONT_WIN_TRICK"; readonly card: CardId; readonly highest: CardId }
  /** Eli kesin alır. */
  | { readonly code: "WINS_TRICK"; readonly card: CardId }
  /** Eli alabilir (olasılık). */
  | { readonly code: "MAY_WIN_TRICK"; readonly card: CardId; readonly chance: number }
  /** Eli alırsa yerdeki cezalı kartları yer. */
  | { readonly code: "TAKES_PENALTY"; readonly card: CardId; readonly count: number; readonly contract: ContractKind }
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
    }
  /** Eli almadan büyük kartını eritir. */
  | { readonly code: "SHED_HIGH_CARD"; readonly card: CardId }
  /** Eli almaz ama daha büyük kartı elinde kalır. */
  | { readonly code: "KEEPS_HIGH_CARD"; readonly card: CardId; readonly kept: CardId }
  /** En küçük kaçış kartını gereksiz harcar. */
  | { readonly code: "WASTES_LOW_CARD"; readonly card: CardId }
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
  /** Çıkarım: oyuncuda o renk yok (ilk kanıt: `trickIndex`. elde attığı `card`). */
  | {
      readonly code: "PLAYER_VOID";
      readonly seat: Seat;
      readonly suit: Suit;
      readonly card: CardId;
      readonly trickIndex: number;
      readonly why: InferenceReason;
    }
  /** Kontrat: koz rengi güçlü (uzunluk ve büyük kartlar). */
  | { readonly code: "TRUMP_STRONG"; readonly suit: Suit; readonly length: number; readonly honors: readonly CardId[] }
  /** Kontrat: bu cezada beklenen kaybın düşük. `expected` ≤ 0 puan. */
  | { readonly code: "LOW_PENALTY"; readonly contract: ContractKind; readonly expected: number };

export type ReasonCode = Reason["code"];

export interface CardOption {
  readonly card: CardId;
  readonly rating: Rating;
  /** Bu andan el sonuna beklenen puan (ceza oyunlarında negatif). */
  readonly expected: number;
  /** En iyi seçeneğe göre beklenen kayıp (≥ 0). */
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
  /** Beklenen puana göre sıralı (en iyi başta). */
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
  /** En iyiden kötü bir seçenekte ceza alma olasılığı bunu geçerse "Riskli". */
  readonly riskyPenaltyChance: number;
}

export const DEFAULT_THRESHOLDS: RatingThresholds = { good: 5, weak: 30, riskyPenaltyChance: 0.4 };

export interface CoachOptions {
  readonly samples: number;
  readonly selectionSamples: number;
  /** Güvenlik süresi (ms); 0: sınırsız. */
  readonly timeBudgetMs: number;
  readonly thresholds: RatingThresholds;
  readonly now?: () => number;
}

export const DEFAULT_COACH_OPTIONS: CoachOptions = {
  samples: 200,
  selectionSamples: 40,
  timeBudgetMs: 900,
  thresholds: DEFAULT_THRESHOLDS,
};

const MIN_SAMPLES = 8;
/** Bu olasılığın altı "almaz", üstü "alır" sayılır (açılış gerekçeleri için). */
const LOW_CHANCE = 0.2;
const HIGH_CHANCE = 0.8;
/** Sonra oynayanın ceza atma uyarısı bu ceza olasılığından sonra verilir. */
const DUMP_WARNING = 0.02;
const JACK = 11;

/** Derece: en iyi seçenek her zaman "best". */
export function rate(loss: number, penaltyChance: number, isBest: boolean, t: RatingThresholds = DEFAULT_THRESHOLDS): Rating {
  if (isBest) return "best";
  if (loss > t.weak) return "risky";
  if (loss > t.good && penaltyChance > t.riskyPenaltyChance) return "risky";
  if (loss > t.good) return "weak";
  return "good";
}

const pct = (x: number) => Math.round(x * 100);
const round1 = (x: number) => Math.round(x * 10) / 10;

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

/** Her rakip için bilinen renk yoklukları ve ilk kanıtları. */
export function voidFacts(inference: Inference): Reason[] {
  const facts: Reason[] = [];
  for (const seat of SEATS) {
    if (seat === inference.seat) continue;
    for (const suit of inference.voids[seat]) {
      const evidence =
        inference.facts.find((f) => f.seat === seat && f.suit === suit) ??
        inference.facts.find((f) => f.seat === seat && f.excluded.some((c) => suitOf(c) === suit));
      if (evidence === undefined) continue; // Kalan kartlardan çıkan yokluk: kanıt kartı yok.
      facts.push({ code: "PLAYER_VOID", seat, suit, card: evidence.card, trickIndex: evidence.trickIndex, why: evidence.reason });
    }
  }
  return facts;
}

interface Sampled {
  readonly legal: readonly CardId[];
  readonly expected: readonly number[];
  readonly winChance: readonly number[];
  readonly penaltyChance: readonly number[];
  readonly heuristic: CardId;
  readonly samples: number;
}

function sampleCards(view: PlayerView, legal: readonly CardId[], rng: () => number, options: CoachOptions, inference: Inference): Sampled {
  const now = options.now ?? Date.now;
  const started = now();
  const ctx = contextFromView(view, legal);
  const heuristic = ID_OF[heuristicCard(ctx, countingKnowledge(inference))]!;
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
  const n = ctx.legal.length;
  const totals = new Float64Array(n);
  const wins = new Float64Array(n);
  const penalties = new Float64Array(n);
  const stats: FirstTrickStats = { won: false, score: 0 };
  let done = 0;
  const outOfTime = () => options.timeBudgetMs > 0 && done >= MIN_SAMPLES && now() - started > options.timeBudgetMs;
  while (done < options.samples && !outOfTime()) {
    const hands = sampleHands(inference, rng).map((h) => h.map(indexOf));
    const start: SimStart = { ...base, hands };
    for (let i = 0; i < n; i++) {
      totals[i] = totals[i]! + rollout(start, ctx.legal[i]!, stats);
      if (stats.won) wins[i] = wins[i]! + 1;
      if (stats.score < 0) penalties[i] = penalties[i]! + 1;
    }
    done++;
  }
  const d = Math.max(1, done);
  return {
    legal: ctx.legal.map((c) => ID_OF[c]!),
    expected: Array.from(totals, (x) => x / d),
    winChance: Array.from(wins, (x) => x / d),
    penaltyChance: Array.from(penalties, (x) => x / d),
    heuristic,
    samples: done,
  };
}

/** Bir kartın gerekçeleri (önem sırasıyla). */
function cardReasons(view: PlayerView, inference: Inference, legal: readonly CardId[], card: CardId, winChance: number, penaltyChance: number): Reason[] {
  const contract = view.contract!;
  const trump = view.trump;
  const plays = view.currentTrick.plays;
  const later = laterSeats(view);
  const penaltyGame = contract !== "koz";
  const reasons: Reason[] = [];
  const suit = suitOf(card);

  if (plays.length === 0) {
    if (contract === "koz" && suit === trump) reasons.push({ code: "DRAWS_TRUMPS", card });
    if (winChance <= LOW_CHANCE) reasons.push({ code: "LEAD_SAFE", card, chance: pct(winChance) });
    else if (winChance >= HIGH_CHANCE) reasons.push({ code: "LEAD_WINS", card, chance: pct(winChance) });
    else reasons.push({ code: "MAY_WIN_TRICK", card, chance: pct(winChance) });
    return reasons;
  }

  const led = suitOf(plays[0]!.card);
  const winnerSeat = trickWinner(plays, trump);
  const highest = plays.find((p) => p.seat === winnerSeat)!.card;
  const follows = suit === led;
  const winsNow = beats(card, highest, trump);

  if (!follows) {
    if (contract === "koz" && suit === trump) reasons.push({ code: "RUFFS", card });
    else if (penaltyGame && isPenaltyCard(contract, card)) reasons.push({ code: "DUMPS_PENALTY", card });
    else if (penaltyGame && rankOf(card) >= JACK) reasons.push({ code: "SHED_HIGH_CARD", card });
    else reasons.push({ code: "DISCARDS", card });
  }

  if (!winsNow) {
    if (follows) reasons.push({ code: "WONT_WIN_TRICK", card, highest });
  } else if (later.length === 0 || winChance >= 0.99) {
    reasons.push({ code: "WINS_TRICK", card });
  } else {
    reasons.push({ code: "MAY_WIN_TRICK", card, chance: pct(winChance) });
  }

  if (penaltyGame && winsNow) {
    const onTable = plays.filter((p) => isPenaltyCard(contract, p.card)).length + (isPenaltyCard(contract, card) ? 1 : 0);
    if (onTable > 0 && PENALTY_CARD_COUNT[contract as keyof typeof PENALTY_CARD_COUNT] !== undefined) {
      reasons.push({ code: "TAKES_PENALTY", card, count: onTable, contract });
    }
    const dump = dumpWarning(view, inference, later, led, penaltyChance);
    if (dump) reasons.push(dump);
  }

  // Ceza oyununda rengi izleyip eli almayan kartlar: büyük kartı eritmek mi, küçüğü saklamak mı.
  if (penaltyGame && follows && !winsNow) {
    const safe = legal.filter((c) => suitOf(c) === led && !beats(c, highest, trump));
    const higher = safe.filter((c) => rankOf(c) > rankOf(card));
    const lower = safe.filter((c) => rankOf(c) < rankOf(card));
    if (higher.length === 0 && lower.length > 0) reasons.push({ code: "SHED_HIGH_CARD", card });
    else if (higher.length > 0 && lower.length === 0) reasons.push({ code: "WASTES_LOW_CARD", card });
    else if (higher.length > 0) reasons.push({ code: "KEEPS_HIGH_CARD", card, kept: higher[higher.length - 1]! });
  }
  return reasons;
}

/** Sonra oynayan ve rengi olmayabilecek oyuncu ceza kartı atabilir mi. */
function dumpWarning(view: PlayerView, inference: Inference, later: readonly Seat[], led: Suit, penaltyChance: number): Reason | null {
  const contract = view.contract!;
  if (!(contract === "kupa" || contract === "kiz" || contract === "erkek" || contract === "rifki")) return null;
  if (later.length === 0 || penaltyChance < DUMP_WARNING) return null;
  const known = later.find((s) => inference.voids[s].includes(led));
  let seat = known;
  if (seat === undefined) {
    // Bilinen yokluk yoksa: o renkten en az kartı olabilecek sonraki oyuncu.
    const ledCount = (s: Seat) => inference.possible[s].filter((c) => suitOf(c) === led).length;
    seat = [...later].sort((a, b) => ledCount(a) - ledCount(b))[0]!;
  }
  return {
    code: "NEXT_PLAYER_MAY_DUMP",
    seat,
    suit: led,
    contract,
    known: known !== undefined,
    forced: view.rules.mustDiscardPenaltyWhenVoid,
  };
}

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
      options: [{ card, rating: "best", expected: 0, loss: 0, winChance: 0, penaltyChance: 0, reasons: [{ code: "FORCED", card }] }],
      facts,
      samples: 0,
    };
  }

  const sampled = sampleCards(view, legal, rng, options, inference);
  // En iyi: en yüksek beklenen puan; eşitlikte Zor'un seçimi (Ekstra zor ile aynı).
  let bestIndex = sampled.legal.indexOf(sampled.heuristic);
  if (bestIndex < 0) bestIndex = 0;
  sampled.legal.forEach((_, i) => {
    if (sampled.expected[i]! > sampled.expected[bestIndex]! + 1e-9) bestIndex = i;
  });
  const bestExpected = sampled.expected[bestIndex]!;

  const cardOptions: CardOption[] = sampled.legal.map((card, i) => {
    const loss = Math.max(0, bestExpected - sampled.expected[i]!);
    const winChance = sampled.winChance[i]!;
    const penaltyChance = sampled.penaltyChance[i]!;
    return {
      card,
      rating: rate(loss, penaltyChance, i === bestIndex, options.thresholds),
      expected: round1(sampled.expected[i]!),
      loss: round1(loss),
      winChance: round1(winChance * 100) / 100,
      penaltyChance: round1(penaltyChance * 100) / 100,
      reasons: cardReasons(view, inference, sampled.legal, card, winChance, penaltyChance),
    };
  });
  const best = sampled.legal[bestIndex]!;
  cardOptions.sort((a, b) => (a.card === best ? -1 : b.card === best ? 1 : b.expected - a.expected));

  // En iyi kart eli almıyorsa, eli almanın neden tehlikeli olduğunu da söyle (başka seçeneğin uyarısı).
  const top = cardOptions[0]!;
  if (!top.reasons.some((r) => r.code === "NEXT_PLAYER_MAY_DUMP")) {
    const warning = cardOptions.flatMap((o) => o.reasons).find((r) => r.code === "NEXT_PLAYER_MAY_DUMP");
    if (warning) cardOptions[0] = { ...top, reasons: [...top.reasons.slice(0, 1), warning, ...top.reasons.slice(1)] };
  }
  return { kind: "card", best, options: cardOptions, facts, samples: sampled.samples };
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
  const totals = new Float64Array(choices.length);
  let done = 0;
  const outOfTime = () => options.timeBudgetMs > 0 && done >= MIN_SAMPLES && now() - started > options.timeBudgetMs;
  while (choices.length > 1 && done < options.selectionSamples && !outOfTime()) {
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
      totals[i] = totals[i]! + rollout(start, null);
    });
    done++;
  }
  const d = Math.max(1, done);
  const scored = choices.map((choice, i) => {
    const expected = totals[i]! / d;
    return { choice, expected, advantage: expected - handTotal(choice.contract, view.rules) / 4 + strategicAdjustment(choice.contract, view) };
  });
  let bestIndex = 0;
  scored.forEach((s, i) => {
    if (s.advantage > scored[bestIndex]!.advantage + 1e-9) bestIndex = i;
  });
  const best = scored[bestIndex]!;
  const contractOptions: ContractOption[] = scored
    .map((s, i) => {
      const loss = Math.max(0, best.advantage - s.advantage);
      return { ...s.choice, advantage: round1(s.advantage), loss: round1(loss), rating: rate(loss, 0, i === bestIndex, options.thresholds) };
    })
    .sort((a, b) => b.advantage - a.advantage);

  const reasons: Reason[] = [];
  if (best.choice.contract === "koz" && best.choice.trump !== null) {
    const suit = best.choice.trump;
    const ofSuit = view.hand.filter((c) => suitOf(c) === suit);
    reasons.push({ code: "TRUMP_STRONG", suit, length: ofSuit.length, honors: ofSuit.filter((c) => rankOf(c) >= JACK) });
  } else {
    reasons.push({ code: "LOW_PENALTY", contract: best.choice.contract, expected: Math.round(Math.min(0, best.expected)) });
  }
  return { kind: "contract", best: best.choice, options: contractOptions, reasons, samples: done };
}
