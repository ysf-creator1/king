/**
 * Kontrat seçimi için el gücü (Orta ve Zor; docs/AI.md §2).
 *
 * Her seçenek için "avantaj" hesaplanır: o kontratta adil payım (toplam puanın dörtte biri) ile
 * elimle beklediğim puan arasındaki fark. Bütün cezalar eninde sonunda oynandığından, seçen oyuncu
 * kendi elinin en çok avantaj sağladığı kontratı seçer.
 */
import {
  ACE,
  JACK,
  KING,
  PENALTY_CARD_COUNT,
  QUEEN,
  SUITS,
  handTotal,
  isPenalty,
  isPenaltyCard,
  rankOf,
  selectionRights,
  suitOf,
  type CardId,
  type ContractKind,
  type PlayerView,
  type Suit,
  type TableRules,
} from "@king/engine/view";
import type { ContractChoice } from "./policy.js";

const DANGER: Readonly<Record<number, number>> = { 14: 0.85, 13: 0.65, 12: 0.45, 11: 0.3, 10: 0.18, 9: 0.1, 8: 0.05 };

function bySuit(hand: readonly CardId[]): Map<Suit, number[]> {
  const m = new Map<Suit, number[]>(SUITS.map((s) => [s, []]));
  for (const c of hand) m.get(suitOf(c))!.push(rankOf(c));
  for (const ranks of m.values()) ranks.sort((a, b) => a - b);
  return m;
}

/** Ceza oyununda elin "el alma tehlikesi" (ham puan). */
function trickDanger(hand: readonly CardId[]): number {
  let danger = 0;
  for (const [, ranks] of bySuit(hand)) {
    if (ranks.length === 0) {
      danger -= 0.3; // Renk yokluğu: başka renkte büyük kart ya da ceza atılabilir.
      continue;
    }
    for (const r of ranks) {
      const low = ranks.filter((x) => x <= 6 && x < r).length;
      danger += (DANGER[r] ?? 0.02) * Math.max(0.25, 1 - 0.15 * low);
    }
  }
  return Math.max(0, danger);
}

let averageDanger: number | null = null;

/** Rastgele ellerde ortalama tehlike (bir kez, sabit tohumla hesaplanır). */
function meanDanger(): number {
  if (averageDanger !== null) return averageDanger;
  let seed = 0x2545f491;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const deck = SUITS.flatMap((s) => [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((r) => `${s}${r}` as CardId));
  let sum = 0;
  const n = 2000;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 13; j++) {
      const k = j + Math.floor(rand() * (52 - j));
      [deck[j], deck[k]] = [deck[k]!, deck[j]!];
    }
    sum += trickDanger(deck.slice(0, 13));
  }
  averageDanger = sum / n;
  return averageDanger;
}

/** Elimdeki bir ceza kartını kendimin alma olasılığı (kaba tahmin). */
function ownPenaltyRisk(kind: ContractKind, card: CardId, suitRanks: readonly number[]): number {
  const r = rankOf(card);
  const higherMine = suitRanks.filter((x) => x > r).length;
  const lowMine = suitRanks.filter((x) => x <= 6 && x < r).length;
  let risk = 0.2 + 0.2 * higherMine - 0.06 * lowMine;
  if (suitRanks.length <= 2 && r >= QUEEN) risk += 0.15;
  if (kind === "kupa") risk *= (r - 2) / 12 + 0.2;
  if (kind === "rifki") risk += 0.2;
  return Math.min(0.9, Math.max(0.05, risk));
}

/** Ceza kontratında elimle beklenen ceza (pozitif puan). */
export function expectedPenalty(kind: ContractKind, hand: readonly CardId[], rules: TableRules): number {
  const unit = Math.abs(rules.scores[kind]);
  const ratio = trickDanger(hand) / meanDanger();
  switch (kind) {
    case "elAlmaz":
      return unit * 3.25 * ratio;
    case "sonIki":
      return unit * 0.5 * ratio;
    default: {
      const total = PENALTY_CARD_COUNT[kind as keyof typeof PENALTY_CARD_COUNT] ?? 0;
      const suits = bySuit(hand);
      const held = hand.filter((c) => isPenaltyCard(kind, c));
      let cards = 0;
      for (const c of held) cards += ownPenaltyRisk(kind, c, suits.get(suitOf(c))!);
      let takeOther = Math.min(0.8, Math.max(0.03, 0.25 * ratio));
      // Rıfkı: korumasız kupa Ası, atılan kupa Papazını yakalar.
      if (kind === "rifki" && !held.includes("H13") && hand.includes(`H${ACE}`)) takeOther += 0.1;
      // Erkek/Kız: korumasız büyük kartlar atılan ceza kartlarını toplar.
      if (kind === "kiz" || kind === "erkek") {
        for (const [, ranks] of suits) {
          const top = ranks.filter((x) => x === ACE || x === KING).length;
          if (top > 0 && ranks.length <= 3) takeOther += 0.03 * top;
        }
      }
      cards += (total - held.length) * takeOther;
      return unit * cards;
    }
  }
}

/** Koz elinde, `trump` koz olursa beklenen el sayısı. */
export function expectedTrumpTricks(hand: readonly CardId[], trump: Suit): number {
  const suits = bySuit(hand);
  const trumps = suits.get(trump)!;
  const len = trumps.length;
  let tricks = 0;
  let honors = 0;
  const HONOR: Readonly<Record<number, number>> = {
    [ACE]: 1,
    [KING]: len >= 2 ? 0.85 : 0.5,
    [QUEEN]: len >= 3 ? 0.6 : 0.3,
    [JACK]: len >= 4 ? 0.35 : 0,
  };
  for (const r of trumps) {
    const value = HONOR[r] ?? 0;
    if (value > 0) {
      tricks += value;
      honors++;
    }
  }
  tricks += Math.max(0, len - 4) * 0.85;
  let spare = Math.max(0, len - honors);
  for (const [suit, ranks] of suits) {
    if (suit === trump) continue;
    for (const r of ranks) {
      if (r === ACE) tricks += 0.85;
      else if (r === KING && ranks.length >= 2) tricks += 0.55;
      else if (r === QUEEN && ranks.length >= 3) tricks += 0.2;
    }
    if (ranks.length <= 1 && spare > 0) {
      tricks += ranks.length === 0 ? 0.6 : 0.3;
      spare--;
    }
  }
  return Math.min(13, tricks);
}

/** En iyi koz rengi ve beklenen el sayısı (eşitlikte `SUITS` sırası). */
export function bestTrump(hand: readonly CardId[]): { trump: Suit; tricks: number } {
  let best: { trump: Suit; tricks: number } = { trump: SUITS[0], tricks: -1 };
  for (const suit of SUITS) {
    const tricks = expectedTrumpTricks(hand, suit);
    if (tricks > best.tricks + 1e-9) best = { trump: suit, tricks };
  }
  return best;
}

/** Kontratın avantajı: adil pay − beklenen ceza (koz: (beklenen el − 3,25) × birim). */
export function contractAdvantage(kind: ContractKind, hand: readonly CardId[], rules: TableRules): ContractChoice & { advantage: number } {
  if (kind === "koz") {
    const { trump, tricks } = bestTrump(hand);
    return { contract: kind, trump, advantage: rules.scores.koz * (tricks - 3.25) };
  }
  const fair = Math.abs(handTotal(kind, rules)) / 4;
  return { contract: kind, trump: null, advantage: fair - expectedPenalty(kind, hand, rules) };
}

/** Az cezalı (kolay) kontratlar: Zor, ileride kötü bir el için bunları saklar. */
export const EASY_PENALTIES: readonly ContractKind[] = ["elAlmaz", "kupa"];

/**
 * Zor seviyenin stratejik düzeltmesi (seçmeli düzen): bundan sonra yine seçecekse kolay cezaları
 * harcamamak için onlardan küçük bir pay düşer.
 */
export function strategicAdjustment(kind: ContractKind, view: PlayerView): number {
  if (view.rules.selectionMode !== "secmeli" || !isPenalty(kind) || !EASY_PENALTIES.includes(kind)) return 0;
  const rights = selectionRights(view.history, view.seat);
  const leftAfter = rights.penaltiesLeft + rights.trumpsLeft - 1;
  return leftAfter > 0 ? -0.05 * Math.abs(handTotal(kind, view.rules)) : 0;
}

/** Seçeneklerden en yüksek puanlıyı seçer (eşitlikte ilk seçenek). */
export function chooseByAdvantage(
  view: PlayerView,
  legal: readonly ContractKind[],
  strategic: boolean,
): ContractChoice {
  let best: ContractChoice | null = null;
  let bestScore = -Infinity;
  for (const kind of legal) {
    const option = contractAdvantage(kind, view.hand, view.rules);
    const score = option.advantage + (strategic ? strategicAdjustment(kind, view) : 0);
    if (score > bestScore + 1e-9) {
      bestScore = score;
      best = { contract: option.contract, trump: option.trump };
    }
  }
  if (best === null) throw new Error("Seçilecek kontrat yok");
  return best;
}
