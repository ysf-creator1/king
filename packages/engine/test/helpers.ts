import {
  ALL_CARD_IDS,
  CLASSIC_RULES,
  SUITS,
  apply,
  canRequestRedeal,
  createGame,
  legalCards,
  legalContracts,
  sortCards,
  type Action,
  type CardId,
  type ContractKind,
  type GameEvent,
  type GameState,
  type PlayContext,
  type Seat,
  type Suit,
  type TableRules,
  type TrickPlay,
} from "../src/index.js";

export function rulesWith(overrides: Partial<TableRules> = {}): TableRules {
  return { ...CLASSIC_RULES, ...overrides };
}

/** legalPlays için bağlam: `trick` "S10@1" biçiminde (kart@koltuk) ya da yalnız kart. */
export function ctx(
  contract: ContractKind,
  opts: { trump?: Suit; trick?: string[]; trumpBroken?: boolean; heartsBroken?: boolean; rules?: Partial<TableRules> } = {},
): PlayContext {
  const trick: TrickPlay[] = (opts.trick ?? []).map((t, i) => {
    const [card, seat] = t.split("@");
    return { card: card as CardId, seat: (seat === undefined ? i + 1 : Number(seat)) as Seat };
  });
  return {
    contract,
    trump: opts.trump ?? null,
    rules: rulesWith(opts.rules),
    trick,
    trumpBroken: opts.trumpBroken ?? false,
    heartsBroken: opts.heartsBroken ?? false,
  };
}

export const ids = (s: string): CardId[] => (s.trim() === "" ? [] : (s.trim().split(/\s+/) as CardId[]));

/** Verilen kartları koltuklara koyar, eksikleri kalan desteden sırayla tamamlar (her el 13). */
export function fillHands(partial: [string, string, string, string]): [CardId[], CardId[], CardId[], CardId[]] {
  const hands = partial.map(ids);
  const used = new Set(hands.flat());
  if (used.size !== hands.flat().length) throw new Error("Aynı kart iki kez verildi");
  const rest = ALL_CARD_IDS.filter((c) => !used.has(c));
  for (const h of hands) {
    if (h.length > 13) throw new Error("13'ten fazla kart");
    while (h.length < 13) h.push(rest.shift()!);
  }
  return hands.map(sortCards) as [CardId[], CardId[], CardId[], CardId[]];
}

/** Elleri elle verilmiş, kontratı seçilmiş bir oyun (ilk el). */
export function rigged(opts: {
  hands: [string, string, string, string];
  contract: ContractKind;
  trump?: Suit;
  selector?: Seat;
  rules?: Partial<TableRules>;
}): GameState {
  const rules = rulesWith({ firstHandsPenaltyOnly: 0, ...opts.rules, firstSelector: "manual" });
  const selector = opts.selector ?? 0;
  let { state } = createGame(rules, { seed: 1, firstSelector: selector });
  const hands = fillHands(opts.hands);
  state = { ...state, hands };
  if (state.phase === "select") {
    state = apply(state, { type: "selectContract", seat: selector, contract: opts.contract, trump: opts.trump ?? null }).state;
  }
  return state;
}

/** Bir kartı oynatır; sırası olan oyuncu `card`'ı atar. */
export function play(state: GameState, card: string): GameState {
  return apply(state, { type: "playCard", seat: state.turn!, card: card as CardId }).state;
}

export function playMany(state: GameState, cards: string): GameState {
  return ids(cards).reduce(play, state);
}

/** El bitene kadar herkes ilk yasal kartını oynar. */
export function playOutHand(state: GameState): GameState {
  let s = state;
  while (s.phase === "play") s = play(s, legalCards(s, s.turn!)[0]!);
  return s;
}

export interface SimOptions {
  /** Zayıf elle yeniden dağıtım isteme olasılığı. */
  readonly redealChance?: number;
  /** Her yasal kartı oynamadan önce bağımsız hakem denetimi. */
  readonly referee?: (state: GameState, seat: Seat, card: CardId, legal: readonly CardId[]) => void;
  readonly onEvents?: (state: GameState, events: readonly GameEvent[]) => void;
  readonly onStep?: (state: GameState) => void;
  /** Uygulanmadan hemen önce: durum ve eylem. */
  readonly onAction?: (state: GameState, action: Action) => void;
}

/** Rastgele yasal hamlelerle bir partiyi baştan sona oynar. */
export function simulateGame(rules: TableRules, seed: number, rnd: () => number, opts: SimOptions = {}): GameState {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
  let { state, events } = createGame(rules, { seed, firstSelector: 0 });
  opts.onEvents?.(state, events);
  let guard = 0;
  while (state.phase !== "gameOver") {
    if (++guard > 20000) throw new Error("Oyun bitmedi");
    opts.onStep?.(state);
    let action: Action;
    if (state.phase === "select") {
      const options = legalContracts(state, state.selector);
      if (options.length === 0) throw new Error(`Seçenek yok: el ${state.handIndex}, koltuk ${state.selector}`);
      const contract = pick(options);
      action = { type: "selectContract", seat: state.selector, contract, trump: contract === "koz" ? pick(SUITS) : null };
    } else if (state.phase === "handComplete") {
      action = { type: "nextHand" };
    } else {
      const redealer = opts.redealChance ? ([0, 1, 2, 3] as Seat[]).find((s) => canRequestRedeal(state, s)) : undefined;
      if (redealer !== undefined && rnd() < opts.redealChance!) {
        action = { type: "requestRedeal", seat: redealer };
      } else {
        const seat = state.turn!;
        const legal = legalCards(state, seat);
        if (legal.length === 0) throw new Error("Yasal kart yok");
        const card = pick(legal);
        opts.referee?.(state, seat, card, legal);
        action = { type: "playCard", seat, card };
      }
    }
    opts.onAction?.(state, action);
    ({ state, events } = apply(state, action));
    opts.onEvents?.(state, events);
  }
  return state;
}

export const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
