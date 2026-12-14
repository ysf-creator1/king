/**
 * Simülasyon yardımcıları: rastgele yasal hamlelerle tam partiler ve motordan bağımsız bir hakem.
 * Hakem `legalPlays` kodunu kullanmaz; kuralları KURALLAR.md'den ayrıca yazar.
 */
import {
  JACK,
  KING,
  QUEEN,
  expectedTotal,
  handTotal,
  rankOf,
  suitOf,
  type CardId,
  type GameState,
  type Seat,
  type TableRules,
} from "../src/index.js";
import { createRandom } from "../src/rng.js";
import { simulateGame, sum } from "./helpers.js";

function penaltyOf(contract: string, c: CardId): boolean {
  const r = rankOf(c);
  if (contract === "kupa") return suitOf(c) === "H";
  if (contract === "kiz") return r === QUEEN;
  if (contract === "erkek") return r === KING || r === JACK;
  if (contract === "rifki") return c === "H13";
  return false;
}

/** Atılan kart kurallara aykırıysa açıklama döner. */
export function refereeViolation(state: GameState, seat: Seat, card: CardId): string | null {
  const rules = state.rules;
  const hand = state.hands[seat];
  const contract = state.contract!;
  const trump = state.trump;
  if (!hand.includes(card)) return "elde olmayan kart";
  const plays = state.currentTrick.plays;
  const suit = suitOf(card);
  if (plays.length === 0) {
    if (contract === "koz" && rules.noTrumpLeadUntilBroken && !state.trumpBroken && suit === trump && hand.some((c) => suitOf(c) !== trump)) {
      return "koz kırılmadan kozla açtı";
    }
    if ((contract === "kupa" || contract === "rifki") && rules.noHeartLeadUntilBroken && !state.heartsBroken && suit === "H" && hand.some((c) => suitOf(c) !== "H")) {
      return "kupa kırılmadan kupayla açtı";
    }
    return null;
  }
  const led = suitOf(plays[0]!.card);
  const hasLed = hand.some((c) => suitOf(c) === led);
  if (hasLed && suit !== led) return "renk izlemedi";
  const ledOnTable = plays.filter((p) => suitOf(p.card) === led).map((p) => rankOf(p.card));
  const topLed = Math.max(...ledOnTable);

  if (contract === "koz") {
    const trumpsOnTable = plays.filter((p) => suitOf(p.card) === trump).map((p) => rankOf(p.card));
    const topTrump = trumpsOnTable.length ? Math.max(...trumpsOnTable) : 0;
    const myTrumps = hand.filter((c) => suitOf(c) === trump);
    if (!hasLed && rules.trumpMustRuff && myTrumps.length > 0 && suit !== trump) return "koz atmadı";
    const overtakeApplies = rules.trumpMustOvertake && (led === trump || (!hasLed && rules.overtakeScope === "anyTrump"));
    if (overtakeApplies && suit === trump && rankOf(card) < topTrump && myTrumps.some((c) => rankOf(c) > topTrump)) {
      return "koz yükseltmedi";
    }
    return null;
  }
  if (hasLed) {
    const beaten = hand.filter((c) => suitOf(c) === led && penaltyOf(contract, c) && rankOf(c) < topLed);
    const dropRule = rules.mustDropPenaltyWhenBeaten && ["kiz", "erkek", "rifki"].includes(contract);
    if (dropRule && beaten.length > 0) return beaten.includes(card) ? null : "ceza kartını tuttu";
    if (rules.penaltyMustOvertake && rankOf(card) < topLed && hand.some((c) => suitOf(c) === led && rankOf(c) > topLed)) {
      return "büyük atmadı";
    }
    return null;
  }
  if (rules.mustDiscardPenaltyWhenVoid && !penaltyOf(contract, card) && hand.some((c) => penaltyOf(contract, c))) {
    return "ceza kartını atmadı";
  }
  return null;
}

export interface SimStats {
  games: number;
  hands: number;
  earlyEnds: number;
  redeals: number;
  kings: number;
}

/** `count` parti oynar; her ihlalde hata fırlatır. */
export function runSimulations(
  rulesFor: (i: number, rnd: () => number) => TableRules,
  count: number,
  baseSeed: number,
  opts: { requireZeroSum?: boolean } = {},
): SimStats {
  const stats: SimStats = { games: 0, hands: 0, earlyEnds: 0, redeals: 0, kings: 0 };
  for (let i = 0; i < count; i++) {
    const rnd = createRandom(baseSeed + i * 7919);
    const rules = rulesFor(i, rnd);
    const seen = new Set<CardId>();
    const final = simulateGame(rules, baseSeed + i, rnd, {
      redealChance: 0.5,
      referee: (state, seat, card) => {
        const v = refereeViolation(state, seat, card);
        if (v !== null) throw new Error(`Kural ihlali (parti ${i}, el ${state.handIndex}): ${v} — ${seat} ${card}`);
      },
      onEvents: (_state, events) => {
        for (const e of events) {
          switch (e.type) {
            case "handDealt":
              seen.clear();
              break;
            case "redealRequested":
              stats.redeals++;
              break;
            case "cardPlayed":
              if (seen.has(e.card)) throw new Error(`Kart iki kez oynandı: ${e.card}`);
              seen.add(e.card);
              break;
            case "handScored":
              stats.hands++;
              if (e.early) stats.earlyEnds++;
              if (sum(e.scores) !== handTotal(e.contract, rules)) {
                throw new Error(`El toplamı yanlış (parti ${i}, el ${e.handIndex}): ${sum(e.scores)}`);
              }
              break;
          }
        }
      },
    });
    stats.games++;
    if (final.kingBy !== null) stats.kings++;
    const total = sum(final.totals);
    if (total !== expectedTotal(rules, final.history)) throw new Error(`Toplam tutmuyor (parti ${i}): ${total}`);
    if (opts.requireZeroSum && total !== 0) throw new Error(`Sıfır toplam bozuldu (parti ${i}): ${total}`);
    if (final.kingBy === null && final.history.length !== final.totalHands) throw new Error(`Eksik el (parti ${i})`);
  }
  return stats;
}
