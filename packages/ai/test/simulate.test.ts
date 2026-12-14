import {
  CLASSIC_RULES,
  SEATS,
  apply,
  createGame,
  createRandom,
  legalCards,
  legalPlays,
  viewFor,
  type ContractKind,
  type GameState,
  type Seat,
  type Suit,
  type TableRules,
} from "@king/engine";
import { describe, expect, it } from "vitest";
import { ID_OF, indexOf, suitIndex } from "../src/cardIndex.js";
import { bestTrump } from "../src/contractChoice.js";
import { easyPolicy, infer, sampleHands } from "../src/index.js";
import { contextFromView } from "../src/knowledge.js";
import { legalIndices, rollout } from "../src/simulate.js";

const KINDS: readonly ContractKind[] = ["elAlmaz", "kupa", "erkek", "kiz", "sonIki", "rifki", "koz"];
const FLAGS = [
  "trumpMustRuff",
  "trumpMustOvertake",
  "noTrumpLeadUntilBroken",
  "penaltyMustOvertake",
  "noHeartLeadUntilBroken",
  "mustDiscardPenaltyWhenVoid",
  "mustDropPenaltyWhenBeaten",
] as const;

/** Kolay botlarla oynanan ellerden ara durumlar. */
function* positions(rules: TableRules, deals: number): Generator<GameState> {
  const r: TableRules = { ...rules, firstHandsPenaltyOnly: 0, misdealIfWeakTrumpHand: false, firstSelector: "manual" };
  for (let deal = 0; deal < deals; deal++) {
    const contract = KINDS[deal % KINDS.length]!;
    const selector = (deal % 4) as Seat;
    let state = createGame(r, { seed: 300 + deal, firstSelector: selector }).state;
    const trump: Suit | null = contract === "koz" ? bestTrump(state.hands[selector]).trump : null;
    state = apply(state, { type: "selectContract", seat: selector, contract, trump }).state;
    const rng = createRandom(deal);
    while (state.phase === "play") {
      yield state;
      const seat = state.turn!;
      state = apply(state, { type: "playCard", seat, card: easyPolicy.chooseCard(viewFor(state, seat), legalCards(state, seat), rng) }).state;
    }
  }
}

describe("simülasyon: yasal kartlar motorla aynı", () => {
  it.each(FLAGS.flatMap((flag) => [true, false].map((on) => [flag, on] as const)))("%s = %s", (flag, on) => {
    const rules: TableRules = { ...CLASSIC_RULES, overtakeScope: flag === "trumpMustOvertake" ? "anyTrump" : "trumpLed", [flag]: on };
    let compared = 0;
    for (const state of positions(rules, 14)) {
      // Sıradaki oyuncu ve bir başkası için (başkasının eliyle de aynı kural).
      for (const seat of [state.turn!, ((state.turn! + 1) % 4) as Seat]) {
        const ctx = {
          contract: state.contract!,
          trump: state.trump,
          rules: state.rules,
          trick: state.currentTrick.plays,
          trumpBroken: state.trumpBroken,
          heartsBroken: state.heartsBroken,
        };
        const expected = legalPlays(state.hands[seat], ctx);
        const got = legalIndices(state.hands[seat].map(indexOf), {
          ...ctx,
          trump: state.trump === null ? -1 : suitIndex(state.trump),
          trick: state.currentTrick.plays.map((p) => ({ seat: p.seat, card: indexOf(p.card) })),
        }).map((i) => ID_OF[i]);
        expect(got).toEqual(expected);
        compared++;
      }
    }
    expect(compared).toBeGreaterThan(600);
  });
});

describe("örnekleme", () => {
  it("dağılımlar kart sayılarına ve çıkarımlara uyar, bilinmeyen her kart bir kez dağıtılır", () => {
    let n = 0;
    for (const state of positions(CLASSIC_RULES, 21)) {
      if (n++ % 3 !== 0) continue;
      const seat = state.turn!;
      const inf = infer(viewFor(state, seat));
      const rng = createRandom(n);
      for (let k = 0; k < 4; k++) {
        const hands = sampleHands(inf, rng);
        expect(hands[seat]).toEqual(state.hands[seat]);
        const dealt = SEATS.filter((s) => s !== seat).flatMap((s) => {
          expect(hands[s]).toHaveLength(inf.counts[s]);
          expect(hands[s].every((c) => inf.possible[s].includes(c))).toBe(true);
          expect(inf.certain[s].every((c) => hands[s].includes(c))).toBe(true);
          return hands[s];
        });
        expect([...dealt].sort()).toEqual([...inf.unknown].sort());
      }
    }
  });

  it("aynı rng aynı dağılımı verir; farklı rng farklı dağılım", () => {
    const state = createGame(CLASSIC_RULES, { seed: 5, firstSelector: 0 }).state;
    const inf = infer(viewFor(state, 0));
    expect(sampleHands(inf, createRandom(1))).toEqual(sampleHands(inf, createRandom(1)));
    expect(sampleHands(inf, createRandom(1))).not.toEqual(sampleHands(inf, createRandom(2)));
  });
});

describe("rollout", () => {
  it("puan kontratın sınırları içinde kalır", () => {
    let n = 0;
    for (const state of positions(CLASSIC_RULES, 14)) {
      if (n++ % 5 !== 0) continue;
      const seat = state.turn!;
      const view = viewFor(state, seat);
      const inf = infer(view);
      const hands = sampleHands(inf, createRandom(n)).map((h) => h.map(indexOf));
      const played = new Array<boolean>(52).fill(false);
      for (const t of state.tricks) for (const p of t.plays) played[indexOf(p.card)] = true;
      for (const p of state.currentTrick.plays) played[indexOf(p.card)] = true;
      const legal = legalCards(state, seat).map(indexOf);
      const unit = state.rules.scores[state.contract!];
      const max = state.contract === "sonIki" ? 2 : 13;
      const { penaltiesLeft } = contextFromView(view, legalCards(state, seat));
      for (const card of legal) {
        const score = rollout(
          {
            rules: state.rules,
            contract: state.contract!,
            trump: state.trump === null ? -1 : suitIndex(state.trump),
            me: seat,
            hands,
            trick: state.currentTrick.plays.map((p) => ({ seat: p.seat, card: indexOf(p.card) })),
            trickIndex: state.tricks.length,
            trumpBroken: state.trumpBroken,
            heartsBroken: state.heartsBroken,
            played,
            voids: SEATS.map(() => [false, false, false, false]),
            penaltiesLeft,
          },
          card,
        );
        expect(Number.isFinite(score)).toBe(true);
        expect(Math.abs(score)).toBeLessThanOrEqual(Math.abs(unit) * max);
        expect(score % unit === 0 || score === 0).toBe(true);
        expect(Math.sign(score) * Math.sign(unit)).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
