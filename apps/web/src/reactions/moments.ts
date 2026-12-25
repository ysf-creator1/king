import type { PlayerView } from "@king/engine";
import type { BaseView } from "@king/games";
import type { Moment } from "./bots";

/** Botların tepki verebileceği büyük olaylar ve el sonu notları (ModuleTable'daki büyük anlarla aynı). */
export const BIG_EVENTS: ReadonlySet<string> = new Set(["pisti", "allLetters"]);
/** Masada büyük yazılan olaylar: `BIG_EVENTS` ve botların tepki vermediği ihale sonuçları (söz tuttu, battı), "Tek" sözü. */
export const LOUD_EVENTS: ReadonlySet<string> = new Set([...BIG_EVENTS, "kept", "sunk", "tek"]);
export const BIG_NOTES: ReadonlySet<string> = new Set(["okeyDiscard", "pairs", "fromHand", "mars", "backgammon", "failed", "double", "mate"]);

/** En iyi puanı alanlar; herkes eşitse kimse (tepkiye değmez). */
function best(scores: readonly number[], low: boolean): number[] {
  if (scores.length === 0) return [];
  const top = low ? Math.min(...scores) : Math.max(...scores);
  if (scores.every((x) => x === top)) return [];
  return scores.flatMap((x, seat) => (x === top ? [seat] : []));
}

/** Ortak masadaki son an: oyun sonu, el sonu (büyük notla ya da kazananla) ya da son büyük olay. */
export function moduleMoment(view: BaseView, lowWins = false): Moment | null {
  if (view.phase === "over" && view.winners && view.winners.length > 0) return { key: `over-${view.round}`, kind: "over", seat: -1, winners: view.winners };
  if (view.phase === "roundOver" && view.result) {
    const big = view.result.notes.find((n) => BIG_NOTES.has(n.code) && n.seat !== undefined);
    if (big) return { key: `big-r${view.round}`, kind: "big", seat: big.seat! };
    const winners = best(view.result.deltas.slice(0, view.players), lowWins);
    return winners.length > 0 ? { key: `round-${view.round}`, kind: "round", seat: -1, winners } : null;
  }
  const event = view.events.findLast((e) => BIG_EVENTS.has(e.type));
  return event ? { key: `big-${event.id}`, kind: "big", seat: event.seat } : null;
}

/** King masasındaki son an (göreli koltuklar): el sonu ya da oyun sonu. */
export function kingMoment(view: PlayerView): Moment | null {
  if (view.phase === "gameOver") {
    const winners = best(view.totals, false);
    return winners.length > 0 ? { key: "king-over", kind: "over", seat: -1, winners } : null;
  }
  if (view.phase === "handComplete") {
    const hand = view.history.at(-1);
    if (!hand) return null;
    const winners = best(hand.scores, false);
    return winners.length > 0 ? { key: `king-h${hand.handIndex}`, kind: "round", seat: -1, winners } : null;
  }
  return null;
}
