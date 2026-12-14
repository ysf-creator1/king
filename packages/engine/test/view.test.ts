/** Gizli bilgi yasağı (docs/AI.md §1): PlayerView başka oyuncunun elini ve rastgelelik durumunu içermez. */
import { describe, expect, it } from "vitest";
import {
  CLASSIC_RULES,
  createGame,
  legalCards,
  legalCardsFromView,
  legalContracts,
  legalContractsFromView,
  viewFor,
  type CardId,
  type GameState,
  type PerSeat,
  type Seat,
} from "../src/index.js";
import * as publicApi from "../src/view.js";
import { createRandom } from "../src/rng.js";
import { rulesWith, simulateGame } from "./helpers.js";

const SEATS: Seat[] = [0, 1, 2, 3];
const CARD_PATTERN = /"([SHDC](?:1[0-4]|[2-9]))"/g;

function cardsIn(value: unknown): Set<string> {
  return new Set([...JSON.stringify(value).matchAll(CARD_PATTERN)].map((m) => m[1]!));
}

/** Oynanmış (herkesin gördüğü) kartlar. */
function playedCards(state: GameState): Set<string> {
  return new Set([...state.tricks.flatMap((t) => t.plays), ...state.currentTrick.plays].map((p) => p.card));
}

describe("PlayerView", () => {
  it("yalnız kendi eli ve oynanmış kartlar görünür (bütün parti boyunca)", () => {
    let checked = 0;
    simulateGame(rulesWith({ firstSelector: "random" }), 21, createRandom(3), {
      redealChance: 1,
      onStep: (state) => {
        const visible = playedCards(state);
        for (const seat of SEATS) {
          const view = viewFor(state, seat);
          expect(view.hand).toEqual(state.hands[seat]);
          for (const card of cardsIn(view)) {
            expect(state.hands[seat].includes(card as CardId) || visible.has(card), `${seat}: ${card}`).toBe(true);
          }
          checked++;
        }
      },
    });
    expect(checked).toBeGreaterThan(3000);
  });

  it("rastgelelik durumu ve tohum görünmez", () => {
    const { state } = createGame(CLASSIC_RULES, { seed: 123456 });
    const json = JSON.stringify(viewFor(state, 0));
    expect(json).not.toMatch(/"rng"|"seed"|"hands"/);
    expect(json).not.toContain(String(state.rng));
  });

  it("rakip elleri farklı dağıtılsa da görüş aynı", () => {
    let { state } = createGame(rulesWith({ firstSelector: "manual" }), { seed: 9, firstSelector: 0 });
    state = { ...state, phase: "play", contract: "kupa", turn: 0 };
    const others = [...state.hands[1], ...state.hands[2], ...state.hands[3]].reverse();
    const reshuffled = {
      ...state,
      hands: [state.hands[0], others.slice(0, 13), others.slice(13, 26), others.slice(26)] as unknown as PerSeat<readonly CardId[]>,
    };
    expect(reshuffled.hands).not.toEqual(state.hands);
    expect(viewFor(reshuffled, 0)).toEqual(viewFor(state, 0));
  });

  it("görüşten hesaplanan yasal hamleler motorunkiyle aynı", () => {
    simulateGame(CLASSIC_RULES, 5, createRandom(5), {
      onStep: (state) => {
        for (const seat of SEATS) {
          const view = viewFor(state, seat);
          expect(legalCardsFromView(view)).toEqual(legalCards(state, seat));
          expect(legalContractsFromView(view)).toEqual(legalContracts(state, seat));
        }
      },
    });
  });

  it("görüş düz JSON", () => {
    const { state } = createGame(CLASSIC_RULES, { seed: 2 });
    const view = viewFor(state, 1);
    expect(JSON.parse(JSON.stringify(view))).toEqual(view);
  });

  it("herkese açık API (@king/engine/view) durum ya da eylem fonksiyonu dışa aktarmaz", () => {
    for (const name of ["createGame", "apply", "viewFor", "legalCards", "nextRandom", "shuffle", "createRandom"]) {
      expect(publicApi).not.toHaveProperty(name);
    }
  });
});
