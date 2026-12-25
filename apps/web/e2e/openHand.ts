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
  const text = JSON.stringify({ game: "batak", state, players: 4, level: "easy", cast: ["hasmet", "gul", "sabri"], savedAt: Date.now() });
  await page.addInitScript((value) => {
    localStorage.setItem("king.unfinishedWiped", "1");
    if (!sessionStorage.getItem("batak")) localStorage.setItem("king.games.batak.table", value);
    sessionStorage.setItem("batak", "1");
  }, text);
}

/** Eşli Batak: ihale bende ve bir sonraki kartımla sözüm tutuluyor ("BATMADIN :)" duyurusu). */
export function nearlyKept(): BatakState {
  for (let seed = 1; seed < 400; seed++) {
    let state = openHandTable(0, 0, seed);
    while (state.phase === "play") {
      const seat = batakGame.acting(state)[0]!;
      const cards = playableCards(batakGame.viewFor(state, seat));
      const next = batakGame.apply(state, seat, { type: "play", card: cards[0]! });
      if (next.events.some((e) => e.type === "sunk")) break;
      if (next.events.some((e) => e.type === "kept")) {
        if (seat === 0 && next.phase === "play") return state;
        break;
      }
      state = next;
    }
  }
  throw new Error("Uygun el bulunamadı");
}
