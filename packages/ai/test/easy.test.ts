import {
  CLASSIC_RULES,
  SEATS,
  apply,
  createGame,
  createRandom,
  expectedTotal,
  legalCards,
  legalContracts,
  shuffle,
  sortCards,
  viewFor,
  type Action,
  type CardId,
  type GameState,
  type PerSeat,
  type PlayerView,
  type Seat,
  type TableRules,
} from "@king/engine";
import { describe, expect, it } from "vitest";
import { easyPolicy, easyRuleCard, policyFor } from "../src/index.js";

/** Sıradaki botun eylemi (oyun sonunda null). Web uygulamasındaki oturum döngüsünün aynısı. */
function nextAction(state: GameState, rng: () => number): Action | null {
  if (state.phase === "gameOver") return null;
  if (state.phase === "handComplete") return { type: "nextHand" };
  if (state.phase === "select") {
    const seat = state.selector;
    const choice = easyPolicy.chooseContract(viewFor(state, seat), legalContracts(state, seat), rng);
    return { type: "selectContract", seat, contract: choice.contract, trump: choice.trump };
  }
  for (const seat of SEATS) {
    const view = viewFor(state, seat);
    if (view.canRequestRedeal && easyPolicy.wantsRedeal(view, rng)) return { type: "requestRedeal", seat };
  }
  const seat = state.turn!;
  return { type: "playCard", seat, card: easyPolicy.chooseCard(viewFor(state, seat), legalCards(state, seat), rng) };
}

function playGame(rules: TableRules, seed: number): GameState {
  const rng = createRandom(seed ^ 0x5eed);
  let state = createGame(rules, { seed, firstSelector: 0 }).state;
  for (let steps = 0; steps < 20_000; steps++) {
    const action = nextAction(state, rng);
    if (action === null) return state;
    state = apply(state, action).state;
  }
  throw new Error("Parti bitmedi");
}

const NATUREL: TableRules = { ...CLASSIC_RULES, selectionMode: "naturel" };

describe("Kolay yapay zekâ: tam partiler", () => {
  it.each([
    ["klasik", CLASSIC_RULES],
    ["naturel", NATUREL],
    ["cw + gevşek kurallar", { ...CLASSIC_RULES, direction: "cw", trumpMustRuff: false, noHeartLeadUntilBroken: false, endWhenPenaltiesGone: false }],
  ] as const)("%s: 150 parti yasal hamlelerle biter, toplam tutar", (_name, rules) => {
    for (let seed = 1; seed <= 150; seed++) {
      const end = playGame(rules, seed);
      expect(end.phase).toBe("gameOver");
      expect(end.history).toHaveLength(end.totalHands);
      expect(end.totals.reduce((a, b) => a + b, 0)).toBe(expectedTotal(rules, end.history));
    }
  });
});

/** Rakip elleri, her rakibin kart sayısı korunarak yeniden dağıtılmış kopya. */
function reshuffleOpponents(state: GameState, seat: Seat, seed: number): GameState {
  const others = SEATS.filter((s) => s !== seat);
  const pool = others.flatMap((s) => state.hands[s]);
  const [mixed] = shuffle(pool, seed);
  const hands = [...state.hands] as CardId[][];
  let at = 0;
  for (const s of others) {
    const n = state.hands[s].length;
    hands[s] = sortCards(mixed.slice(at, at + n));
    at += n;
  }
  return { ...state, hands: hands as unknown as PerSeat<readonly CardId[]> };
}

/** Oyunu `steps` hamle ilerletir ve sırası gelen oyuncuyu döner. */
function midGame(seed: number, steps: number): GameState {
  const rng = createRandom(seed);
  let state = createGame(CLASSIC_RULES, { seed, firstSelector: 0 }).state;
  for (let i = 0; i < steps; i++) {
    const action = nextAction(state, rng);
    if (action === null || action.type === "nextHand") break;
    state = apply(state, action).state;
  }
  return state;
}

describe("Kolay yapay zekâ: gizli bilgi yok (docs/AI.md §1)", () => {
  it("rakip elleri farklı dağıtılsa da aynı görüş ve aynı rng ile aynı kararı verir", () => {
    let compared = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const state = midGame(seed, 3 + (seed % 40));
      if (state.phase !== "play" && state.phase !== "select") continue;
      const seat = (state.phase === "play" ? state.turn : state.selector)!;
      const other = reshuffleOpponents(state, seat, seed * 7919);
      expect(other.hands).not.toEqual(state.hands);
      const a = viewFor(state, seat);
      const b = viewFor(other, seat);
      expect(b).toEqual(a);
      if (state.phase === "play") {
        const ca = easyPolicy.chooseCard(a, legalCards(state, seat), createRandom(seed));
        const cb = easyPolicy.chooseCard(b, legalCards(other, seat), createRandom(seed));
        expect(cb).toBe(ca);
      } else {
        const ca = easyPolicy.chooseContract(a, legalContracts(state, seat), createRandom(seed));
        const cb = easyPolicy.chooseContract(b, legalContracts(other, seat), createRandom(seed));
        expect(cb).toEqual(ca);
      }
      compared++;
    }
    expect(compared).toBeGreaterThan(40);
  });

  it("verilen görüşte başka oyuncunun elindeki hiçbir kart yoktur", () => {
    const state = midGame(42, 10);
    for (const seat of SEATS) {
      const json = JSON.stringify(viewFor(state, seat));
      const played = new Set(state.tricks.flatMap((t) => t.plays.map((p) => p.card)));
      for (const s of SEATS) {
        if (s === seat) continue;
        for (const card of state.hands[s]) {
          if (!played.has(card)) expect(json).not.toContain(`"${card}"`);
        }
      }
    }
  });
});

function view(partial: Partial<PlayerView>): PlayerView {
  const base = viewFor(createGame(CLASSIC_RULES, { seed: 1, firstSelector: 0 }).state, 0);
  return { ...base, ...partial };
}

describe("Kolay yapay zekâ: basit kural", () => {
  it("ceza oyununda en küçük kartı atar", () => {
    const v = view({ contract: "kupa", currentTrick: { leader: 3, plays: [{ seat: 3, card: "S9" }] } });
    expect(easyRuleCard(v, ["S14", "S5", "S12"])).toBe("S5");
  });

  it("koz oyununda açarken en büyük kartı atar", () => {
    const v = view({ contract: "koz", trump: "H", currentTrick: { leader: 0, plays: [] } });
    expect(easyRuleCard(v, ["S3", "C14", "D10"])).toBe("C14");
  });

  it("koz oyununda eli alan en küçük kartı, alamıyorsa en küçük kartı atar", () => {
    const plays = [{ seat: 3 as Seat, card: "S9" as CardId }];
    const v = view({ contract: "koz", trump: "H", currentTrick: { leader: 3, plays } });
    expect(easyRuleCard(v, ["S14", "S10", "S12"])).toBe("S10");
    expect(easyRuleCard(v, ["S2", "S5", "S8"])).toBe("S2");
  });

  it("tek yasal kart varsa onu atar", () => {
    expect(easyPolicy.chooseCard(view({}), ["D7"], () => 0.99)).toBe("D7");
  });

  it("koz seçerse en uzun rengi koz yapar", () => {
    const v = view({ hand: ["S2", "S5", "S9", "S11", "H3", "D4", "D8", "C2", "C3", "C5", "C9", "C12", "C14"] });
    expect(easyPolicy.chooseContract(v, ["koz"], () => 0.3)).toEqual({ contract: "koz", trump: "C" });
    expect(easyPolicy.chooseContract(v, ["kupa"], () => 0.3)).toEqual({ contract: "kupa", trump: null });
  });

  it("hazır olmayan seviyeler şimdilik Kolay'a düşer", () => {
    expect(policyFor("expert")).toBe(easyPolicy);
  });
});
