import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTO_NEXT_MS } from "../game/pause";
import { createTablesStore, moduleOf, type TablesStore } from "./store";

/** Bilgisayara karşı ara verme: durdurma ve yerime bot. */

let seed = 3;
const random = () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;
const make = () => createTablesStore({ timing: () => ({ botMin: 10, botMax: 10, trickHold: 50 }), random, storage: localStorage });
const acting = (store: TablesStore) => moduleOf(store.getState().table!.game).acting(store.getState().table!.state);

beforeEach(() => {
  localStorage.clear();
  seed = 3;
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("bilgisayara karşı ara verme", () => {
  it("durdurunca botlar da ben de oynayamam; sürdürünce kaldığı yerden sürer; masadan kalkınca ara biter", async () => {
    const store = make();
    store.getState().start("okey");
    store.getState().pauseGame("stop");
    const { view, pausedAt } = store.getState();
    expect(pausedAt).toBe(Date.now());
    await vi.advanceTimersByTimeAsync(60_000);
    store.getState().act({ type: "draw" });
    store.getState().nextRound();
    expect(store.getState().view).toBe(view);
    store.getState().unpause();
    expect(store.getState().pausedAt).toBeNull();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(acting(store)).toEqual([0]);

    store.getState().pauseGame("stop");
    store.getState().leave();
    store.getState().resume("okey");
    expect(store.getState().pausedAt).toBeNull();
  });

  it("gerçek zamanlı oyunda kelimenin süresi de durur", async () => {
    const store = make();
    store.getState().start("kelimeYarisi");
    await vi.advanceTimersByTimeAsync(2_000);
    store.getState().pauseGame("stop");
    const clock = () => (store.getState().view as unknown as { clock: number }).clock;
    const at = clock();
    await vi.advanceTimersByTimeAsync(300_000);
    store.getState().unpause();
    expect(clock()).toBe(at);
  });

  it.each(["pisti", "okey", "tavla"] as const)("%s: bot benim yerime de oynar, el özeti kendiliğinden geçer; hamlemle ya da 'Masaya dön' ile dönerim", { timeout: 20_000 }, async (game) => {
    const store = make();
    store.getState().setOptions(game, { level: "easy" });
    store.getState().start(game);
    store.getState().pauseGame("bot");
    expect(store.getState().autoplay).toBe(true);
    for (let i = 0; i < 3000 && store.getState().view!.phase === "play"; i++) await vi.advanceTimersByTimeAsync(50);
    if (store.getState().view!.phase === "roundOver") {
      const { round } = store.getState().view!;
      await vi.advanceTimersByTimeAsync(AUTO_NEXT_MS + 100);
      expect(store.getState().view!.round).toBe(round + 1);
      expect(store.getState().autoplay).toBe(true);
    }
    store.getState().start(game);
    expect(store.getState().autoplay).toBe(false);
    store.getState().pauseGame("bot");
    store.getState().takeOver();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(acting(store)).toContain(0);
  });
});
