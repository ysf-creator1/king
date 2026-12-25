import type { Page } from "@playwright/test";
import { batakGame, defaultRules, playableCards, BATAK_FIELDS, type BatakRules, type BatakState } from "@king/games";

/** Eşli Batak'ta ihaleyi `declarer` almış, eşinin eli açılmış masa; `plays` kart atılmış. */
export function openHandTable(declarer: number, plays: number, seed = 5): BatakState {
  const rules = { ...defaultRules<BatakRules>(BATAK_FIELDS), mode: "partners" as const, minBid: 8, rounds: 5 };
  let state: BatakState = { ...batakGame.create(rules, 4, seed), dealer: (declarer + 3) % 4, turn: declarer };
  for (const bid of [8, 0, 0, 0]) state = batakGame.apply(state, state.turn, { type: "bid", bid });
  state = batakGame.apply(state, declarer, { type: "trump", suit: "S" });
  for (let i = 0; i < plays; i++) {
    const seat = batakGame.acting(state)[0]!;
    state = batakGame.apply(state, seat, { type: "play", card: playableCards(batakGame.viewFor(state, seat))[0]! });
  }
  return state;
}

/** Masayı kayıtlı oyun olarak koyar: ana ekrandan "Devam et" ile açılır. */
export async function saveBatak(page: Page, state: BatakState): Promise<void> {
  const text = JSON.stringify({ game: "batak", state, players: 4, level: "easy", cast: ["hasmet", "gul", "sabri"], savedAt: 1 });
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem("batak")) localStorage.setItem("king.games.batak.table", value);
    sessionStorage.setItem("batak", "1");
  }, text);
}
