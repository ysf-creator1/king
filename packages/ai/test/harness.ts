/**
 * Test düzeneği: motorla tam oyun ve tek el oynatma (yapay zekâ testleri ve güç karşılaştırmaları).
 * Yalnız testlerde: tam GameState'i kullanır, ama politikalara her zaman yalnız viewFor() verilir.
 */
import {
  CLASSIC_RULES,
  CONTRACT_KINDS,
  SEATS,
  apply,
  createGame,
  createRandom,
  legalCards,
  legalContracts,
  viewFor,
  type Action,
  type ContractKind,
  type GameState,
  type PerSeat,
  type Seat,
  type TableRules,
} from "@king/engine";
import type { CardPolicy } from "../src/index.js";
import { bestTrump } from "../src/contractChoice.js";

export type Policies = PerSeat<CardPolicy>;

/** Sıradaki eylem (oyun sonunda null). Web oturumundaki döngünün aynısı. */
export function nextAction(state: GameState, policies: Policies, rng: () => number): Action | null {
  if (state.phase === "gameOver") return null;
  if (state.phase === "handComplete") return { type: "nextHand" };
  if (state.phase === "select") {
    const seat = state.selector;
    const choice = policies[seat].chooseContract(viewFor(state, seat), legalContracts(state, seat), rng);
    return { type: "selectContract", seat, contract: choice.contract, trump: choice.trump };
  }
  for (const seat of SEATS) {
    const view = viewFor(state, seat);
    if (view.canRequestRedeal && policies[seat].wantsRedeal(view, rng)) return { type: "requestRedeal", seat };
  }
  const seat = state.turn!;
  return { type: "playCard", seat, card: policies[seat].chooseCard(viewFor(state, seat), legalCards(state, seat), rng) };
}

export function playGame(rules: TableRules, seed: number, policies: Policies): GameState {
  const rng = createRandom(seed ^ 0x5eed);
  let state = createGame(rules, { seed, firstSelector: 0 }).state;
  for (let steps = 0; steps < 20_000; steps++) {
    const action = nextAction(state, policies, rng);
    if (action === null) return state;
    state = apply(state, action).state;
  }
  throw new Error("Parti bitmedi");
}

const ANY_CONTRACT: TableRules = { ...CLASSIC_RULES, firstHandsPenaltyOnly: 0, misdealIfWeakTrumpHand: false };

/** Tek el: verilen kontratla, `selector` seçer ve açar; elin puanları. */
export function playHand(
  seed: number,
  contract: ContractKind,
  selector: Seat,
  policies: Policies,
  rules: TableRules = ANY_CONTRACT,
): PerSeat<number> {
  let state = createGame({ ...rules, firstSelector: "manual" }, { seed, firstSelector: selector }).state;
  const trump = contract === "koz" ? bestTrump(state.hands[selector]).trump : null;
  state = apply(state, { type: "selectContract", seat: selector, contract, trump }).state;
  const rng = createRandom(seed * 31 + 7);
  while (state.phase === "play") {
    const seat = state.turn!;
    const card = policies[seat].chooseCard(viewFor(state, seat), legalCards(state, seat), rng);
    state = apply(state, { type: "playCard", seat, card }).state;
  }
  return state.history[state.history.length - 1]!.scores;
}

/**
 * Eşli karşılaştırma: aynı dağıtımlar ve kontratlarla, sınanan koltukta `a` ve `b` oynar
 * (diğer üç koltukta `others`). `a`'nın el başına ortalama puan farkı (a − b).
 */
export function duplicateEdge(a: CardPolicy, b: CardPolicy, others: CardPolicy, deals: number, kinds = CONTRACT_KINDS): number {
  let diff = 0;
  for (let d = 0; d < deals; d++) {
    const seat = (d % 4) as Seat;
    const selector = ((d >> 2) % 4) as Seat;
    const contract = kinds[d % kinds.length]!;
    const seed = 1000 + d * 7919;
    const with_ = (p: CardPolicy) => SEATS.map((s) => (s === seat ? p : others)) as unknown as Policies;
    diff += playHand(seed, contract, selector, with_(a))[seat] - playHand(seed, contract, selector, with_(b))[seat];
  }
  return diff / deals;
}
