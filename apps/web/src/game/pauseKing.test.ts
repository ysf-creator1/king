import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTO_NEXT_MS } from "./pause";
import { memorySlot } from "./saveSlot";
import { HUMAN_SEAT } from "./session";
import { createGameStore } from "./store";

const make = () => {
  const store = createGameStore({ coach: () => null, slot: memorySlot(), random: () => 0.5, seed: () => 4242, settings: { speed: "instant" } });
  store.getState().startGame({ selectionMode: "secmeli", levels: ["easy", "easy", "easy"] });
  return store;
};

describe("King'de ara verme", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("durdurunca hiçbir şey oynanmaz (ayar değişse de); sürdürünce kaldığı yerden sürer", async () => {
    const store = make();
    store.getState().pauseGame("stop");
    const { session } = store.getState();
    store.getState().updateSettings({ speed: "normal" });
    store.getState().selectContract("rifki", null);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(store.getState().session).toBe(session);
    store.getState().unpause();
    store.getState().selectContract("rifki", null);
    expect(store.getState().session).not.toBe(session);
  });

  it("bot benim yerime seçer, oynar ve sonraki ele geçer; kendi hamlem beni masaya döndürür", async () => {
    const store = make();
    store.getState().pauseGame("bot");
    for (let i = 0; i < 3000 && store.getState().session!.state.phase !== "handComplete"; i++) await vi.advanceTimersByTimeAsync(20);
    expect(store.getState().session!.state.phase).toBe("handComplete");
    // Oturumdaki koltuk insan kalır: kayıt ve istatistik bozulmaz.
    expect(store.getState().session!.seats[HUMAN_SEAT].kind).toBe("human");
    await vi.advanceTimersByTimeAsync(AUTO_NEXT_MS - 100);
    expect(store.getState().session!.state.handIndex).toBe(0);
    for (let i = 0; i < 100 && store.getState().session!.state.handIndex === 0; i++) await vi.advanceTimersByTimeAsync(20);
    expect(store.getState().session!.state.handIndex).toBe(1);
    expect(store.getState().autoplay).toBe(true);
    store.getState().takeOver();
    for (let i = 0; i < 100; i++) await vi.advanceTimersByTimeAsync(100);
    const { state } = store.getState().session!;
    expect(state.phase === "select" ? state.selector : state.turn).toBe(HUMAN_SEAT);
    store.getState().leaveTable();
    expect(store.getState()).toMatchObject({ pausedAt: null, autoplay: false });
  });
});
