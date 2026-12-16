/**
 * Ekstra zor için hızlı el simülasyonu (rollout). Örneklenmiş (uydurulmuş) ellerle eli sonuna kadar
 * oynatır; her oyuncu Zor gibi karar verir: kendi elini, oynanmış kartları ve simülasyonda gördüğü
 * renk bitti çıkarımlarını kullanır. Gerçek ellere hiçbir zaman erişmez: yalnız verilen ellerle çalışır.
 *
 * Hız için kartlar sayısal dizindir; yasal kart kuralları motorun `legalPlays` işleviyle aynıdır
 * (test/simulate.test.ts bunu rastgele durumlarla karşılaştırır).
 */
import { DROP_WHEN_BEATEN_KINDS, PENALTY_CARD_COUNT, type ContractKind, type Seat, type TableRules } from "@king/engine/view";
import { CARD_COUNT, RANK_OF, SUIT_OF, penaltyMask } from "./cardIndex.js";
import { heuristicCard, type DecisionContext, type Knowledge, type Play } from "./heuristics.js";

const HEARTS = 1;

export interface LegalContext {
  readonly contract: ContractKind;
  readonly trump: number;
  readonly rules: TableRules;
  readonly trick: readonly Play[];
  readonly trumpBroken: boolean;
  readonly heartsBroken: boolean;
}

function highestOfSuit(trick: readonly Play[], suit: number): number {
  let best = 0;
  for (const p of trick) if (SUIT_OF[p.card] === suit && RANK_OF[p.card]! > best) best = RANK_OF[p.card]!;
  return best;
}

const orAll = (subset: number[], hand: readonly number[]): number[] => (subset.length > 0 ? subset : [...hand]);

/** Motorun `legalPlays` işlevinin kart dizinleriyle aynısı. */
export function legalIndices(hand: readonly number[], ctx: LegalContext): number[] {
  const { rules, contract, trump, trick } = ctx;
  if (hand.length === 0) return [];
  const first = trick[0];
  if (first === undefined) {
    let blocked = -1;
    if (contract === "koz" && rules.noTrumpLeadUntilBroken && !ctx.trumpBroken) blocked = trump;
    if ((contract === "kupa" || contract === "rifki") && rules.noHeartLeadUntilBroken && !ctx.heartsBroken) blocked = HEARTS;
    if (blocked < 0) return [...hand];
    return orAll(
      hand.filter((c) => SUIT_OF[c] !== blocked),
      hand,
    );
  }
  const led = SUIT_OF[first.card]!;
  const follow = hand.filter((c) => SUIT_OF[c] === led);

  if (contract === "koz" && trump >= 0) {
    const highestTrump = highestOfSuit(trick, trump);
    if (follow.length > 0) {
      if (led === trump && rules.trumpMustOvertake) {
        return orAll(
          follow.filter((c) => RANK_OF[c]! > highestTrump),
          follow,
        );
      }
      return follow;
    }
    const trumps = hand.filter((c) => SUIT_OF[c] === trump);
    if (trumps.length === 0) return [...hand];
    let options = trumps;
    if (rules.trumpMustOvertake && rules.overtakeScope === "anyTrump") {
      options = orAll(
        trumps.filter((c) => RANK_OF[c]! > highestTrump),
        trumps,
      );
    }
    if (rules.trumpMustRuff) return options;
    return hand.filter((c) => SUIT_OF[c] !== trump || options.includes(c));
  }

  const pen = penaltyMask(contract);
  if (follow.length > 0) {
    const highestLed = highestOfSuit(trick, led);
    if (rules.mustDropPenaltyWhenBeaten && DROP_WHEN_BEATEN_KINDS.includes(contract)) {
      const drop = follow.filter((c) => pen[c] && RANK_OF[c]! < highestLed);
      if (drop.length > 0) return drop;
    }
    if (rules.penaltyMustOvertake) {
      return orAll(
        follow.filter((c) => RANK_OF[c]! > highestLed),
        follow,
      );
    }
    return follow;
  }
  if (rules.mustDiscardPenaltyWhenVoid) {
    return orAll(
      hand.filter((c) => pen[c]),
      hand,
    );
  }
  return [...hand];
}

function trickWinnerIndex(trick: readonly Play[], trump: number): Seat {
  let best = trick[0]!;
  for (let i = 1; i < trick.length; i++) {
    const p = trick[i]!;
    const s = SUIT_OF[p.card]!;
    const b = SUIT_OF[best.card]!;
    if (s === b ? RANK_OF[p.card]! > RANK_OF[best.card]! : s === trump) best = p;
  }
  return best.seat;
}

/** Simülasyonun başlangıç durumu: o anki masa ve örneklenmiş eller. */
export interface SimStart {
  readonly rules: TableRules;
  readonly contract: ContractKind;
  readonly trump: number;
  /** Puanı hesaplanan oyuncu. */
  readonly me: Seat;
  /** Dört oyuncunun (örneklenmiş) elleri, kart dizinleri. */
  readonly hands: readonly (readonly number[])[];
  /** Yerdeki kartlar. */
  readonly trick: readonly Play[];
  readonly trickIndex: number;
  readonly trumpBroken: boolean;
  readonly heartsBroken: boolean;
  /** Daha önceki ellerde ve yerde oynanmış kartlar. */
  readonly played: readonly boolean[];
  /** Bilinen renk yoklukları: [seat][suit]. */
  readonly voids: readonly (readonly boolean[])[];
  readonly penaltiesLeft: number;
}

/** Simülasyondaki bir oyuncunun gözünden bilgi: kendi eli + oynananlar + gözlenen renk yoklukları. */
class SimKnowledge implements Knowledge {
  perspective: Seat = 0;
  private readonly denom = new Float64Array(4);

  constructor(
    private readonly owner: Int8Array,
    private readonly counts: number[],
    private readonly voids: boolean[][],
  ) {}

  setPerspective(seat: Seat): void {
    this.perspective = seat;
    for (let suit = 0; suit < 4; suit++) {
      let d = 0;
      for (let s = 0; s < 4; s++) if (s !== seat && !this.voids[s]![suit]) d += this.counts[s]!;
      this.denom[suit] = d;
    }
  }

  out(card: number): boolean {
    const o = this.owner[card]!;
    return o >= 0 && o !== this.perspective;
  }

  prob(card: number, seat: Seat): number {
    if (seat === this.perspective) return 0;
    const suit = SUIT_OF[card]!;
    if (this.voids[seat]![suit]) return 0;
    const d = this.denom[suit]!;
    return d > 0 ? this.counts[seat]! / d : 0;
  }
}

/** Yerdeki elin sonucu (Koç: "eli alır mı", "ceza yer mi"). `rollout` doldurur. */
export interface FirstTrickStats {
  /** `me` yerdeki eli aldı mı. */
  won: boolean;
  /** `me` oyuncusunun yerdeki elden aldığı puan (ceza oyunlarında negatif ya da 0). */
  score: number;
  /** `me`den sonra bu ele düşen cezalı kart sayısı (renk izlerken bırakılan ya da atılan). */
  added: number;
  /** `me`den sonra rengi izlemeden bu ele cezalı kart atan ilk oyuncu; yoksa -1. */
  dumpSeat: number;
}

/**
 * `me` oyuncusunun kartlarının akıbeti (Koç: "bu kart nasılsa bir el alacak"). Kart dizinine göre;
 * `rollout` yalnız `me`nin elindeki kartları sıfırlayıp doldurur.
 */
export interface CardFate {
  /** Kartın oynandığı eli `me` aldıysa 1. */
  readonly won: Uint8Array;
  /** O elden `me`nin aldığı puan (ceza oyunlarında negatif ya da 0). */
  readonly score: Int16Array;
}

export function createCardFate(): CardFate {
  return { won: new Uint8Array(CARD_COUNT), score: new Int16Array(CARD_COUNT) };
}

/**
 * Yerdeki ele `first` kartını (sırası gelen oyuncu olarak) atar ve eli sonuna kadar oynatır.
 * `me` oyuncusunun bu andan sonra kazandığı puanı döner (ceza oyunlarında negatif).
 * `firstTrick` verilirse yerdeki elin sonucu, `fate` verilirse `me`nin kartlarının akıbeti yazılır.
 */
export function rollout(start: SimStart, firstCard: number | null, firstTrick?: FirstTrickStats, fate?: CardFate): number {
  const { rules, contract, trump, me } = start;
  const ccw = rules.direction === "ccw";
  const pen = penaltyMask(contract);
  const unit = rules.scores[contract];
  const total = PENALTY_CARD_COUNT[contract as keyof typeof PENALTY_CARD_COUNT];
  const canEndEarly = rules.endWhenPenaltiesGone && total !== undefined && contract !== "koz";

  const hands = start.hands.map((h) => [...h]);
  if (fate !== undefined) {
    for (const c of hands[me]!) {
      fate.won[c] = 0;
      fate.score[c] = 0;
    }
  }
  const owner = new Int8Array(CARD_COUNT).fill(-1);
  hands.forEach((h, s) => {
    for (const c of h) owner[c] = s;
  });
  const counts = hands.map((h) => h.length);
  const voids = start.voids.map((v) => [...v]);
  const knowledge = new SimKnowledge(owner, counts, voids);

  let trick: Play[] = [...start.trick];
  let leader: Seat = trick.length > 0 ? trick[0]!.seat : (seatToAct(start) as Seat);
  let turn: Seat = seatAfter(leader, trick.length, ccw);
  let trickIndex = start.trickIndex;
  let trumpBroken = start.trumpBroken;
  let heartsBroken = start.heartsBroken;
  let penaltiesLeft = start.penaltiesLeft;
  let score = 0;
  let forced = firstCard;
  /** Yerdeki elde `me` kartını attı mı (sonrakilerin attıkları sayılır). */
  let afterMe = false;
  let added = 0;
  let dumpSeat = -1;

  while (trickIndex < 13) {
    const hand = hands[turn]!;
    const legalCtx: LegalContext = { contract, trump, rules, trick, trumpBroken, heartsBroken };
    let card: number;
    if (forced !== null) {
      card = forced;
      forced = null;
    } else {
      const legal = legalIndices(hand, legalCtx);
      if (legal.length === 1) {
        card = legal[0]!;
      } else {
        knowledge.setPerspective(turn);
        const ctx: DecisionContext = { seat: turn, contract, trump, rules, hand, legal, trick, trickIndex, penaltiesLeft };
        card = heuristicCard(ctx, knowledge);
      }
    }

    // Kartı oyna, gözlenen renk yokluklarını kaydet.
    const suit = SUIT_OF[card]!;
    if (trick.length > 0) {
      const led = SUIT_OF[trick[0]!.card]!;
      if (suit !== led) {
        voids[turn]![led] = true;
        if (contract === "koz" && rules.trumpMustRuff && suit !== trump && trump >= 0) voids[turn]![trump] = true;
        if (contract === "kupa" && rules.mustDiscardPenaltyWhenVoid && suit !== HEARTS) voids[turn]![HEARTS] = true;
      }
      if (afterMe && trickIndex === start.trickIndex && pen[card]) {
        added++;
        if (suit !== led && dumpSeat < 0) dumpSeat = turn;
      }
    }
    if (trickIndex === start.trickIndex && turn === me) afterMe = true;
    hand.splice(hand.indexOf(card), 1);
    owner[card] = -1;
    counts[turn]!--;
    if (suit === trump) trumpBroken = true;
    if (suit === HEARTS) heartsBroken = true;
    trick.push({ seat: turn, card });

    if (trick.length < 4) {
      turn = seatAfter(turn, 1, ccw);
      continue;
    }
    const winner = trickWinnerIndex(trick, trump);
    let penalties = 0;
    for (const p of trick) if (pen[p.card]) penalties++;
    const before = score;
    if (winner === me) {
      if (contract === "elAlmaz" || contract === "koz") score += unit;
      else if (contract === "sonIki") score += trickIndex >= 11 ? unit : 0;
      else score += penalties * unit;
    }
    if (fate !== undefined && winner === me) {
      for (const p of trick) {
        if (p.seat !== me) continue;
        fate.won[p.card] = 1;
        fate.score[p.card] = score - before;
      }
    }
    if (firstTrick !== undefined && trickIndex === start.trickIndex) {
      firstTrick.won = winner === me;
      firstTrick.score = score - before;
      firstTrick.added = added;
      firstTrick.dumpSeat = dumpSeat;
    }
    penaltiesLeft -= penalties;
    trickIndex++;
    trick = [];
    leader = winner;
    turn = leader;
    if (canEndEarly && penaltiesLeft <= 0) break;
  }
  return score;
}

function seatAfter(seat: Seat, steps: number, ccw: boolean): Seat {
  return ((seat + (ccw ? steps : 3 * steps)) % 4) as Seat;
}

/** Yer boşken sıradaki oyuncu `me` kabul edilir (Ekstra zor yalnız kendi sırasında simüle eder). */
function seatToAct(start: SimStart): Seat {
  return start.me;
}
