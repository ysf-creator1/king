/**
 * Kart seçimi için sezgisel değerlendirme (Orta, Zor ve Ekstra zor simülasyonu ortak kullanır).
 *
 * Her yasal kart için:
 * - Ceza oyunları: maliyet = P(eli alırım) × (beklenen ceza + açma yükü) − kartı elden çıkarmanın kazancı.
 *   "Güvenli altından gir", "renk yoksa en tehlikeli kartı at", "büyük kartları erken erit" bu
 *   hesaptan kendiliğinden çıkar.
 * - Koz: değer = P(eli alırım) − kartın ileride el alma değeri (+ koz çekme ve renk bitirme payı).
 *
 * Bilgi `Knowledge` arayüzünden gelir: Orta oynanmış kartları saymaz, Zor sayar ve çıkarımları
 * kullanır, simülasyon kendi tuttuğu kayıtla çalışır. Kartlar burada sayısal dizindir (cardIndex.ts).
 * Ekstra zor bunu binlerce kez çağırır: karttan bağımsız olasılıklar karar başına bir kez hesaplanır.
 */
import type { ContractKind, Seat, TableRules } from "@king/engine/view";
import { RANK_OF, SUIT_OF, penaltyMask } from "./cardIndex.js";

/** Bakan oyuncunun gözünden kartların yeri. */
export interface Knowledge {
  /** Kart rakiplerden birinin elinde olabilir mi (oynanmamış, yerde değil, bende değil). */
  out(card: number): boolean;
  /** Kartın `seat` oyuncusunun elinde olma olasılığı (0–1). Yalnız `out` doğruysa anlamlı. */
  prob(card: number, seat: Seat): number;
}

export interface Play {
  readonly seat: Seat;
  readonly card: number;
}

export interface DecisionContext {
  readonly seat: Seat;
  readonly contract: ContractKind;
  /** Koz renginin dizini; ceza oyunlarında -1. */
  readonly trump: number;
  readonly rules: TableRules;
  readonly hand: readonly number[];
  readonly legal: readonly number[];
  /** Yerdeki kartlar, atılış sırasıyla. */
  readonly trick: readonly Play[];
  /** Bu elin kaçıncı eli (0–12). */
  readonly trickIndex: number;
  /** Henüz bir elde alınmamış cezalı kart sayısı (yerdekiler ve oynanmamışlar). */
  readonly penaltiesLeft: number;
}

/** Elde tutulan ceza kartının sonunda yenme payı en çok bu kadar sayılır (deneme oyunlarıyla ayarlandı, 30.12.2026). */
const MAX_HELD_PENALTY_RISK = 0.5;

/** `card`, şu an eli alan `best` kartını geçer mi. */
function beats(card: number, best: number, trump: number): boolean {
  const s = SUIT_OF[card]!;
  if (s === SUIT_OF[best]) return RANK_OF[card]! > RANK_OF[best]!;
  return s === trump;
}

/** Bir karar için hesap: karttan bağımsız olasılıklar önbellekte. */
class Evaluator {
  readonly later: Seat[] = [];
  readonly unit: number;
  readonly avg: number;
  readonly pen: readonly boolean[];
  readonly hasPenaltyCards: boolean;
  readonly winNow: number;
  readonly ledNow: number;
  /** [seat * 4 + suit] → o renkte kartı olmama olasılığı. */
  private readonly voidCache = new Float64Array(16).fill(-1);
  /** [seat * 4 + suit] → o renk dışında en az bir ceza kartı tutma olasılığı. */
  private readonly penCache = new Float64Array(16).fill(-1);
  private readonly mySuitCount = [0, 0, 0, 0];

  constructor(
    readonly ctx: DecisionContext,
    readonly k: Knowledge,
  ) {
    const ccw = ctx.rules.direction === "ccw";
    let s = ctx.seat;
    for (let i = ctx.trick.length + 1; i < 4; i++) {
      s = ((s + (ccw ? 1 : 3)) % 4) as Seat;
      this.later.push(s);
    }
    this.unit = Math.abs(ctx.rules.scores[ctx.contract]);
    this.pen = penaltyMask(ctx.contract);
    this.hasPenaltyCards = ctx.contract === "kupa" || ctx.contract === "erkek" || ctx.contract === "kiz" || ctx.contract === "rifki";
    const left = 13 - ctx.trickIndex;
    this.avg =
      ctx.contract === "elAlmaz"
        ? this.unit
        : ctx.contract === "sonIki"
          ? ctx.trickIndex >= 11
            ? this.unit
            : (2 * this.unit) / left
          : (this.unit * ctx.penaltiesLeft) / left;
    let win = -1;
    for (const p of ctx.trick) if (win < 0 || beats(p.card, win, ctx.trump)) win = p.card;
    this.winNow = win;
    this.ledNow = ctx.trick.length > 0 ? SUIT_OF[ctx.trick[0]!.card]! : -1;
    for (const c of ctx.hand) this.mySuitCount[SUIT_OF[c]!]!++;
  }

  /** Oyuncunun [from, to] aralığında testi geçen kartlardan en az birini tutma olasılığı. */
  probAny(seat: Seat, from: number, to: number, test?: (c: number) => boolean): number {
    let none = 1;
    for (let c = from; c <= to; c++) {
      if (this.k.out(c) && (test === undefined || test(c))) none *= 1 - this.k.prob(c, seat);
    }
    return 1 - none;
  }

  voidIn(seat: Seat, suit: number): number {
    const key = seat * 4 + suit;
    let v = this.voidCache[key]!;
    if (v < 0) {
      v = 1 - this.probAny(seat, suit * 13, suit * 13 + 12);
      this.voidCache[key] = v;
    }
    return v;
  }

  penaltyOutside(seat: Seat, suit: number): number {
    const key = seat * 4 + suit;
    let v = this.penCache[key]!;
    if (v < 0) {
      v = this.probAny(seat, 0, 51, (c) => this.pen[c]! && SUIT_OF[c] !== suit);
      this.penCache[key] = v;
    }
    return v;
  }

  /** Renkte dışarıdaki (rakiplerde olabilecek) daha büyük ve daha küçük kart sayısı. */
  around(card: number): { higher: number; lower: number } {
    const start = SUIT_OF[card]! * 13;
    let higher = 0;
    let lower = 0;
    for (let c = start; c < start + 13; c++) {
      if (c === card || !this.k.out(c)) continue;
      if (c > card) higher++;
      else lower++;
    }
    return { higher, lower };
  }

  /** Oyuncunun, kazanan `win` kartını geçme olasılığı. */
  beatProbability(seat: Seat, win: number, led: number): number {
    const start = led * 13;
    const end = start + 12;
    if (this.ctx.contract !== "koz") {
      // Ceza oyunlarında oyuncu ancak elinde daha küçük kart yoksa (ya da isterse) büyük atar.
      const higher = this.probAny(seat, win + 1, end);
      if (higher === 0) return 0;
      const lower = this.probAny(seat, start, win - 1);
      return higher * (0.3 + 0.7 * (1 - lower));
    }
    const trump = this.ctx.trump;
    if (SUIT_OF[win] === trump) {
      const higherTrump = this.probAny(seat, win + 1, trump * 13 + 12);
      return led === trump ? higherTrump : this.voidIn(seat, led) * higherTrump;
    }
    // Açılan renkte kazanan; daha büyük kartla ya da kozla geçilebilir.
    const higher = this.probAny(seat, win + 1, end);
    return Math.min(1, higher + (trump >= 0 ? this.ruffProbability(seat, led) : 0));
  }

  /** Kartı atarsam eli alma olasılığı. */
  winProbability(card: number): number {
    if (this.winNow >= 0 && !beats(card, this.winNow, this.ctx.trump)) return 0;
    const led = this.ledNow >= 0 ? this.ledNow : SUIT_OF[card]!;
    let p = 1;
    if (this.ctx.contract === "koz" && this.ctx.trump >= 0 && SUIT_OF[card] === led && led !== this.ctx.trump) {
      // Dışarıdaki büyük kart sonra oynayanlardan birindedir: As çıkmadan papazla açmak el almaz.
      for (let c = card + 1; c < led * 13 + 13; c++) {
        if (!this.k.out(c)) continue;
        let held = 0;
        for (const s of this.later) held += this.k.prob(c, s);
        p *= Math.max(0, 1 - held);
      }
      for (const s of this.later) p *= 1 - this.ruffProbability(s, led);
      return p;
    }
    for (const s of this.later) p *= 1 - this.beatProbability(s, card, led);
    return p;
  }

  /** Oyuncunun açılan rengi olmayıp koz atma olasılığı. */
  private ruffProbability(seat: Seat, led: number): number {
    return this.voidIn(seat, led) * (1 - this.voidIn(seat, this.ctx.trump)) * (this.ctx.rules.trumpMustRuff ? 1 : 0.85);
  }

  /** Eli alırsam beklenen ceza (yerdekiler + benim kartım + sonrakilerin atacakları). */
  penaltyIfWin(card: number): number {
    const { ctx, unit, pen } = this;
    if (ctx.contract === "elAlmaz") return unit;
    if (ctx.contract === "sonIki") return ctx.trickIndex >= 11 ? unit : 0;
    let e = 0;
    for (const p of ctx.trick) if (pen[p.card]) e += unit;
    if (pen[card]) e += unit;
    const led = this.ledNow >= 0 ? this.ledNow : SUIT_OF[card]!;
    const start = led * 13;
    const dropFactor = ctx.rules.mustDropPenaltyWhenBeaten ? 1 : 0.6;
    for (const s of this.later) {
      const voidLed = this.voidIn(s, led);
      if (ctx.contract === "kupa" && led === 1) {
        e += (1 - voidLed) * unit;
      } else {
        // İzlerken yerdekinden küçük ceza kartını bırakır (Kız, Erkek, Rıfkı).
        for (let c = start; c < card; c++) {
          if (pen[c] && this.k.out(c)) e += this.k.prob(c, s) * unit * dropFactor;
        }
      }
      // Rengi yoksa elindeki bir ceza kartını atar.
      e += voidLed * this.penaltyOutside(s, led) * unit;
    }
    return e;
  }

  /** Ceza oyununda kartı elde tutmanın beklenen maliyeti (atınca kazanılan). */
  holdingCost(card: number): number {
    const { higher, lower } = this.around(card);
    const top = 1 / (higher + 1);
    const winLater = higher === 0 && lower === 0 ? 0.5 : top * (lower > 0 ? lower / (lower + 1) : 0.3);
    let cost = winLater * this.avg * 0.6;
    // Üstünde kart kalmasa da elde tutulan ceza kartı kesin yenmez: başka renk açılınca atılabilir.
    if (this.hasPenaltyCards && this.pen[card]) cost += this.unit * Math.min(MAX_HELD_PENALTY_RISK, Math.max(0.15, top));
    return cost;
  }

  penaltyCost(card: number): number {
    const { ctx } = this;
    const lastTrick = ctx.trickIndex >= 12;
    let cost = 0;
    const pWin = this.winProbability(card);
    if (pWin > 0) cost += pWin * (this.penaltyIfWin(card) + (lastTrick ? 0 : 0.2 * this.avg));
    cost -= this.holdingCost(card);
    const suit = SUIT_OF[card]!;
    // Renk bitirmek, ileride ceza ya da büyük kart atmayı sağlar.
    if (this.mySuitCount[suit] === 1 && !lastTrick) cost -= 0.15 * this.avg;
    // Kız/Erkek/Rıfkı: elinde ceza kartı olan rengi açma (ceza kartın korumasız kalır).
    if (ctx.trick.length === 0 && this.hasPenaltyCards && ctx.contract !== "kupa" && !this.pen[card]) {
      for (const c of ctx.hand) if (c !== card && this.pen[c] && SUIT_OF[c] === suit) cost += 0.15 * this.unit;
    }
    return cost;
  }

  /** Koz elinde kartın ileride el alma değeri (0–1). Değerler deneme oyunlarıyla ayarlandı. */
  futureTrickValue(card: number): number {
    const { higher } = this.around(card);
    // Düşük tutulur: renkler azaldıkça kozla kesilme riski artar, kazanan kart çoğu zaman hemen oynanmalı.
    if (SUIT_OF[card] === this.ctx.trump) return Math.max(1 / (higher + 1), 0.25);
    if (higher === 0) return 0.2;
    if (higher === 1) return 0.1;
    return 0.08;
  }

  trumpValue(card: number): number {
    const { ctx } = this;
    let value = this.winProbability(card) - this.futureTrickValue(card);
    const trump = ctx.trump;
    const suit = SUIT_OF[card]!;
    if (trump >= 0) {
      const myTrumps = this.mySuitCount[trump]!;
      if (ctx.trick.length === 0 && suit === trump) {
        // Kozla açıp rakiplerin kozunu çek: yalnız en büyük kozla (küçük kozla açmak el kaybettirir).
        let outTrumps = 0;
        let higher = 0;
        for (let c = trump * 13; c < trump * 13 + 13; c++) {
          if (!this.k.out(c)) continue;
          outTrumps++;
          if (c > card) higher++;
        }
        if (outTrumps > 0 && higher === 0 && myTrumps >= outTrumps) value += 0.3;
      }
      if (suit !== trump && myTrumps > 0 && this.mySuitCount[suit] === 1) value += 0.25;
    }
    return value;
  }
}

/** Her yasal kartın puanı (büyük olan iyi). Koç ve testler için de kullanılabilir. */
export function scoreCards(ctx: DecisionContext, k: Knowledge): number[] {
  const ev = new Evaluator(ctx, k);
  return ctx.legal.map((card) => (ctx.contract === "koz" ? ev.trumpValue(card) : -ev.penaltyCost(card)));
}

/** Sezgisel en iyi kart (dizin). Eşitlikte önce gelen yasal kart: karar deterministiktir. */
export function heuristicCard(ctx: DecisionContext, k: Knowledge): number {
  if (ctx.legal.length === 1) return ctx.legal[0]!;
  const scores = scoreCards(ctx, k);
  let best = 0;
  for (let i = 1; i < scores.length; i++) if (scores[i]! > scores[best]! + 1e-9) best = i;
  return ctx.legal[best]!;
}
