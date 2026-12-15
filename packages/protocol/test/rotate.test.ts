import {
  CLASSIC_RULES,
  SEATS,
  apply,
  createGame,
  legalCards,
  legalContracts,
  nextRandom,
  viewFor,
  type Action,
  type GameEvent,
  type GameState,
  type TableRules,
} from "@king/engine";
import { legalCardsFromView, legalContractsFromView } from "@king/engine/view";
import { describe, expect, it } from "vitest";
import { rotateEvent, rotatePerSeat, rotateSeat, rotateView, unrotateSeat } from "../src/index.js";

/** Rastgele yasal hamlelerle oynanan partinin her anını ve olaylarını verir. */
function* randomGame(rules: TableRules, seed: number): Generator<{ state: GameState; events: readonly GameEvent[] }> {
  let rng = seed >>> 0;
  const rand = () => {
    const [v, n] = nextRandom(rng);
    rng = n;
    return v;
  };
  let { state, events } = createGame(rules, { seed, firstSelector: 2 });
  yield { state, events };
  while (state.phase !== "gameOver") {
    let action: Action;
    if (state.phase === "handComplete") action = { type: "nextHand" };
    else if (state.phase === "select") {
      const options = legalContracts(state, state.selector);
      const contract = options[Math.floor(rand() * options.length)]!;
      action = { type: "selectContract", seat: state.selector, contract, trump: contract === "koz" ? "S" : null };
    } else {
      const seat = state.turn!;
      const cards = legalCards(state, seat);
      action = { type: "playCard", seat, card: cards[Math.floor(rand() * cards.length)]! };
    }
    ({ state, events } = apply(state, action));
    yield { state, events };
  }
}

/** Döndürmenin bildiği alanlar. PlayerView'a alan eklenirse burası (ve rotateView) güncellenmeli. */
const VIEW_KEYS = [
  "canRequestRedeal",
  "contract",
  "currentTrick",
  "handCounts",
  "handIndex",
  "handScores",
  "hand",
  "heartsBroken",
  "history",
  "kingBy",
  "penaltyCardsTaken",
  "phase",
  "rules",
  "seat",
  "selector",
  "totalHands",
  "totals",
  "trickHistory",
  "tricksTaken",
  "trump",
  "trumpBroken",
  "turn",
].sort();

describe("koltuk döndürme", () => {
  it("rotateSeat ve unrotateSeat birbirinin tersi", () => {
    for (const offset of SEATS) {
      for (const seat of SEATS) {
        expect(unrotateSeat(rotateSeat(seat, offset), offset)).toBe(seat);
      }
      expect(rotateSeat(offset, offset)).toBe(0);
    }
    expect(rotatePerSeat(["a", "b", "c", "d"], 1)).toEqual(["b", "c", "d", "a"]);
  });

  const cases: [string, TableRules][] = [
    ["seçmeli, ccw", CLASSIC_RULES],
    ["seçmeli, cw", { ...CLASSIC_RULES, direction: "cw" }],
    ["naturel", { ...CLASSIC_RULES, selectionMode: "naturel" }],
  ];

  it.each(cases)("yasal hamleleri ve bilgiyi korur (%s)", (_name, rules) => {
    let checked = 0;
    for (const seed of [1, 7, 42]) {
      for (const { state, events } of randomGame(rules, seed)) {
        for (const seat of SEATS) {
          const view = viewFor(state, seat);
          expect(Object.keys(view).sort()).toEqual(VIEW_KEYS);
          const rotated = rotateView(view, seat);
          expect(rotated.seat).toBe(0);
          expect(legalCardsFromView(rotated)).toEqual(legalCardsFromView(view));
          expect(legalContractsFromView(rotated)).toEqual(legalContractsFromView(view));
          expect(rotateView(rotated, -seat)).toEqual(view);
          if (view.turn !== null) expect(rotated.turn === 0).toBe(view.turn === seat);
          for (const e of events) expect(rotateEvent(rotateEvent(e, seat), -seat)).toEqual(e);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it("olaylarda koltukları kaydırır", () => {
    const event: GameEvent = { type: "gameOver", totals: [10, 20, 30, 40], winners: [3], kingBy: 1 };
    expect(rotateEvent(event, 1)).toEqual({ type: "gameOver", totals: [20, 30, 40, 10], winners: [2], kingBy: 0 });
    expect(rotateEvent({ type: "cardPlayed", seat: 0, card: "S2" }, 1)).toEqual({ type: "cardPlayed", seat: 3, card: "S2" });
  });
});
