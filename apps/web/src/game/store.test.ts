import { timingFor } from "./settings";
import { characterByName } from "../bots/characterNames";
import { easyPolicy } from "@king/ai";
import { createRandom, legalCards, legalContracts, viewFor } from "@king/engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HUMAN_SEAT, botDecision, type BotDecision, type GameSession } from "./session";
import { memorySlot, type SaveSlot } from "./saveSlot";
import { createGameStore, redealOffered, type BotDecider, type GameStore } from "./store";

function makeStore(slot: SaveSlot, speed: "normal" | "instant" = "instant"): GameStore {
  let t = 1000;
  return createGameStore({ coach: () => null, slot, now: () => ++t, random: () => 0.5, seed: () => 4242, settings: { speed } });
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
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("botlar kendiliğinden oynar, insan sırasında beklenir", async () => {
    const store = makeStore(memorySlot(), "normal");
    store.getState().startGame({ selectionMode: "secmeli", levels: ["easy", "easy", "easy"] });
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
    store.getState().startGame({ selectionMode: "secmeli", levels: ["easy", "easy", "easy"] });
    const rng = createRandom(1);
    for (let i = 0; i < 2000 && store.getState().heldTrick === null; i++) await humanOrWait(store, rng, 50);
    const held = store.getState().heldTrick;
    expect(held).not.toBeNull();
    expect(held!.plays).toHaveLength(4);
    const before = store.getState().session;
    // Normal hızda el 1700 ms yerde kalır.
    await vi.advanceTimersByTimeAsync(1500);
    expect(store.getState().session).toBe(before);
    await vi.advanceTimersByTimeAsync(300);
    expect(store.getState().heldTrick).toBeNull();
  });

  it("baştan sona 20 el oynanır; her hamlede kaydedilir, bitince kayıt silinir", async () => {
    const slot = memorySlot();
    const store = makeStore(slot);
    store.getState().startGame({ selectionMode: "secmeli", levels: ["easy", "easy", "easy"] });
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
    // Sonuç istatistiğe bir kez yazılır.
    const { stats, session } = store.getState();
    expect(stats.games).toHaveLength(1);
    expect(stats.games[0]).toMatchObject({ id: session!.id, score: end.totals[HUMAN_SEAT], levels: ["easy", "easy", "easy"] });
    expect(stats.games[0]!.hands).toHaveLength(20);
    expect(JSON.parse(localStorage.getItem("king.stats")!).games).toHaveLength(1);
    store.getState().resetStats();
    expect(store.getState().stats.games).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem("king.stats")!).games).toHaveLength(0);
  });

  it("kaydedilen oyun yeni açılışta okunur ve kaldığı yerden sürer", async () => {
    const slot = memorySlot();
    const first = makeStore(slot);
    first.getState().startGame({ selectionMode: "secmeli", levels: ["easy", "easy", "easy"] });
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
    store.getState().startGame({ selectionMode: "naturel", levels: ["easy", "easy", "easy"] });
    expect(slot.load()).toBeDefined();
    store.getState().abandonGame();
    expect(slot.load()).toBeUndefined();
    expect(store.getState().screen).toBe("menu");
  });

  it("rakiplerin seviyeleri ayrı ayrı oturuma yazılır", () => {
    const store = makeStore(memorySlot());
    store.getState().startGame({ selectionMode: "secmeli", levels: ["medium", "expert", "hard"] });
    const seats = store.getState().session!.seats;
    expect(seats.map((s) => s.difficulty)).toEqual([null, "medium", "expert", "hard"]);
    // Adlar seviyeye uyan kahvehane karakterleri ("expert" Zor karakterlerinden).
    expect(seats[0]!.name).toBe("Sen");
    const levels = seats.slice(1).map((s) => characterByName(s.name)?.level);
    expect(levels).toEqual(["medium", "hard", "hard"]);
    expect(new Set(seats.map((s) => s.name)).size).toBe(4);
  });

  it("eşzamansız karar (Web Worker): hesap süresi görsel gecikmeden düşülür, botlar oynar", async () => {
    const calls: number[] = [];
    let t = 1000;
    // Her karar 300 ms "düşünür"; gecikme 850–1150 ms (random 0.5 → 1000 ms).
    const decide: BotDecider = (session) =>
      new Promise<BotDecision | null>((resolve) => {
        calls.push(t);
        setTimeout(() => resolve(botDecision(session)), 300);
      });
    const store = createGameStore({
      coach: () => null,
      slot: memorySlot(),
      now: () => t,
      random: () => 0.5,
      seed: () => 4242,
      settings: { speed: "normal" },
      decide,
    });
    /** Uygulama saati (`now`) ile zamanlayıcılar birlikte, 10 ms adımlarla ilerler. */
    const tick = async (ms: number) => {
      for (let done = 0; done < ms; done += 10) {
        t += 10;
        await vi.advanceTimersByTimeAsync(10);
      }
    };
    store.getState().startGame({ selectionMode: "secmeli", levels: ["expert", "expert", "expert"] });
    const rng = createRandom(2);
    // İnsan kart atar atmaz sıra bota geçen ana kadar oyna (zamanlama o anda başlar).
    let measured = false;
    for (let i = 0; i < 2000 && !measured; i++) {
      const st = store.getState();
      const { state } = st.session!;
      const humanPlays = st.heldTrick === null && state.phase === "play" && state.turn === HUMAN_SEAT && state.currentTrick.plays.length < 3;
      if (!humanPlays || redealOffered(st.session!, st.redealDeclined)) {
        await humanOrWait(store, rng, 50);
        continue;
      }
      st.playCard(easyPolicy.chooseCard(viewFor(state, HUMAN_SEAT), legalCards(state, HUMAN_SEAT), rng));
      const before = store.getState().session;
      // Karar 300 ms'de gelir, kalan süre beklenir: toplam görsel gecikme kadar (hesap ve bekleme toplanmaz).
      const { botMin, botMax } = timingFor(store.getState().settings);
      const delay = botMin + (botMax - botMin) * 0.5;
      await tick(Math.floor((delay - 80) / 10) * 10);
      expect(store.getState().session).toBe(before);
      await tick(100);
      expect(store.getState().session).not.toBe(before);
      measured = true;
    }
    expect(measured).toBe(true);
    expect(calls.length).toBeGreaterThan(0);
  });

  it("eşzamansız karar gelmeden masadan çıkılırsa eski karar uygulanmaz", async () => {
    let release: (() => void) | null = null;
    const decide: BotDecider = (session) =>
      new Promise<BotDecision | null>((resolve) => {
        release = () => resolve(botDecision(session));
      });
    const store = createGameStore({
      coach: () => null,
      slot: memorySlot(),
      now: () => 1,
      random: () => 0,
      seed: () => 77,
      settings: { speed: "instant" },
      decide,
    });
    // İnsan seçiyorsa bota sıra gelene kadar oyna.
    store.getState().startGame({ selectionMode: "naturel", levels: ["easy", "easy", "easy"] });
    const rng = createRandom(5);
    for (let i = 0; i < 50 && release === null; i++) await humanOrWait(store, rng, 10);
    expect(release).not.toBeNull();
    const session = store.getState().session;
    store.getState().leaveTable();
    release!();
    await vi.advanceTimersByTimeAsync(1000);
    expect(store.getState().session).toBeNull();
    expect(store.getState().saved).toBe(session);
  });

  it("eşzamansız karar hata verirse aynı karar ana iş parçacığında hesaplanır", async () => {
    const store = createGameStore({
      coach: () => null,
      slot: memorySlot(),
      now: () => 1,
      random: () => 0,
      seed: () => 4242,
      settings: { speed: "instant" },
      decide: () => Promise.reject(new Error("worker öldü")),
    });
    store.getState().startGame({ selectionMode: "secmeli", levels: ["hard", "hard", "hard"] });
    const rng = createRandom(4);
    const start = store.getState().session!.state;
    for (let i = 0; i < 60; i++) await humanOrWait(store, rng, 10);
    const now = store.getState().session!.state;
    expect(now.tricks.length + now.history.length * 13).toBeGreaterThan(start.tricks.length);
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
