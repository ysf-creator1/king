import { easyPolicy } from "@king/ai";
import { createRandom, legalCards, legalContracts, viewFor } from "@king/engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HUMAN_SEAT, type GameSession } from "./session";
import { memorySlot, type SaveSlot } from "./saveSlot";
import { createGameStore, redealOffered, type GameStore } from "./store";

function makeStore(slot: SaveSlot, speed: "normal" | "instant" = "instant"): GameStore {
  let t = 1000;
  return createGameStore({ slot, now: () => ++t, random: () => 0.5, seed: () => 4242, settings: { speed, oneTapPlay: false } });
}

/** İnsanın sırasıysa Kolay politikayla oynar; değilse zamanı ilerletir. */
async function humanOrWait(store: GameStore, rng: () => number, waitMs = 1000) {
  const st = store.getState();
  const session = st.session!;
  const { state } = session;
  if (st.heldTrick === null && redealOffered(session, st.redealDeclined)) {
    st.declineRedeal();
  } else if (st.heldTrick === null && state.phase === "handComplete") {
    st.nextHand();
  } else if (st.heldTrick === null && state.phase === "select" && state.selector === HUMAN_SEAT) {
    const c = easyPolicy.chooseContract(viewFor(state, HUMAN_SEAT), legalContracts(state, HUMAN_SEAT), rng);
    st.selectContract(c.contract, c.trump);
  } else if (st.heldTrick === null && state.phase === "play" && state.turn === HUMAN_SEAT) {
    st.playCard(easyPolicy.chooseCard(viewFor(state, HUMAN_SEAT), legalCards(state, HUMAN_SEAT), rng));
  } else {
    await vi.advanceTimersByTimeAsync(waitMs);
  }
}

describe("oyun deposu", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("botlar kendiliğinden oynar, insan sırasında beklenir", async () => {
    const store = makeStore(memorySlot(), "normal");
    store.getState().startGame({ selectionMode: "secmeli", difficulty: "easy" });
    expect(store.getState().screen).toBe("table");
    // 20 sn boyunca yalnız botlar oynar; sonunda sıra insanda olmalı (ya da insan seçim yapmalı).
    await vi.advanceTimersByTimeAsync(20_000);
    const { session, heldTrick } = store.getState();
    expect(heldTrick).toBeNull();
    const s = session!.state;
    const waitingHuman =
      (s.phase === "select" && s.selector === HUMAN_SEAT) ||
      (s.phase === "play" && s.turn === HUMAN_SEAT) ||
      redealOffered(session!, null);
    expect(waitingHuman).toBe(true);
  });

  it("tamamlanan el, toplanana kadar yerde tutulur ve bu sırada bot oynamaz", async () => {
    const store = makeStore(memorySlot(), "normal");
    store.getState().startGame({ selectionMode: "secmeli", difficulty: "easy" });
    const rng = createRandom(1);
    for (let i = 0; i < 2000 && store.getState().heldTrick === null; i++) await humanOrWait(store, rng, 50);
    const held = store.getState().heldTrick;
    expect(held).not.toBeNull();
    expect(held!.plays).toHaveLength(4);
    const before = store.getState().session;
    await vi.advanceTimersByTimeAsync(500);
    expect(store.getState().session).toBe(before);
    await vi.advanceTimersByTimeAsync(600);
    expect(store.getState().heldTrick).toBeNull();
  });

  it("baştan sona 20 el oynanır; her hamlede kaydedilir, bitince kayıt silinir", async () => {
    const slot = memorySlot();
    const store = makeStore(slot);
    store.getState().startGame({ selectionMode: "secmeli", difficulty: "easy" });
    const rng = createRandom(8);
    let checkedSave = false;
    for (let i = 0; i < 6000 && store.getState().session!.state.phase !== "gameOver"; i++) {
      await humanOrWait(store, rng);
      if (!checkedSave && store.getState().session!.state.handIndex === 3) {
        const saved = slot.load() as GameSession | undefined;
        expect(saved?.state.handIndex).toBe(3);
        checkedSave = true;
      }
    }
    const end = store.getState().session!.state;
    expect(end.phase).toBe("gameOver");
    expect(end.history).toHaveLength(20);
    expect(checkedSave).toBe(true);
    expect(slot.load()).toBeUndefined();
    expect(store.getState().saved).toBeNull();
  });

  it("kaydedilen oyun yeni açılışta okunur ve kaldığı yerden sürer", async () => {
    const slot = memorySlot();
    const first = makeStore(slot);
    first.getState().startGame({ selectionMode: "secmeli", difficulty: "easy" });
    const rng = createRandom(3);
    for (let i = 0; i < 120; i++) await humanOrWait(first, rng);
    first.getState().leaveTable();
    const snapshot = first.getState().saved!;

    const second = makeStore(slot);
    second.getState().init();
    expect(second.getState().saved).toEqual(snapshot);
    second.getState().continueGame();
    expect(second.getState().screen).toBe("table");
    expect(second.getState().session!.state).toEqual(snapshot.state);
    // Sürer: biraz daha oynanınca durum ilerler.
    for (let i = 0; i < 20; i++) await humanOrWait(second, rng);
    expect(second.getState().session!.state).not.toEqual(snapshot.state);
  });

  it("oyunu bırakınca kayıt silinir", async () => {
    const slot = memorySlot();
    const store = makeStore(slot);
    store.getState().startGame({ selectionMode: "naturel", difficulty: "easy" });
    expect(slot.load()).toBeDefined();
    store.getState().abandonGame();
    expect(slot.load()).toBeUndefined();
    expect(store.getState().screen).toBe("menu");
  });

  it("bozuk kayıt yok sayılır", async () => {
    const slot = memorySlot();
    slot.save({ version: 99 });
    const store = makeStore(slot);
    store.getState().init();
    expect(store.getState().loaded).toBe(true);
    expect(store.getState().saved).toBeNull();
  });
});
