import { easyPolicy, type Advice } from "@king/ai";
import { createRandom, legalCards, legalContracts, viewFor } from "@king/engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRAINING_OFF, quickCoach, trainingWith } from "../test/coach";
import { adviceKey, computeAdvice, rateMove, type CoachFn, type CoachMove, type CoachRequest } from "./coach";
import { memorySlot, type SaveSlot } from "./saveSlot";
import { HUMAN_SEAT } from "./session";
import { createGameStore, redealOffered, type GameStore } from "./store";
import type { TrainingSettings } from "./training";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  };
}

function makeStore(training: TrainingSettings, coach: CoachFn = quickCoach, slot: SaveSlot = memorySlot(), storage = memoryStorage(), coachEnabled = true): GameStore {
  let t = 1000;
  return createGameStore({
    slot,
    storage,
    training,
    coachEnabled,
    coach,
    now: () => ++t,
    random: () => 0.5,
    seed: () => 4242,
    settings: { speed: "instant" },
  });
}

/** Sıra insanda bir kart oynamaya gelene kadar ilerler (kontratı Kolay seçer, yeniden dağıtımı reddeder). */
async function untilHumanPlays(store: GameStore) {
  const rng = createRandom(3);
  for (let i = 0; i < 500; i++) {
    const st = store.getState();
    const session = st.session!;
    const { state } = session;
    if (st.heldTrick === null && state.phase === "play" && state.turn === HUMAN_SEAT && !redealOffered(session, st.redealDeclined)) return;
    if (st.heldTrick === null && redealOffered(session, st.redealDeclined)) st.declineRedeal();
    else if (st.heldTrick === null && state.phase === "handComplete") st.nextHand();
    else if (st.heldTrick === null && state.phase === "select" && state.selector === HUMAN_SEAT) {
      const c = easyPolicy.chooseContract(viewFor(state, HUMAN_SEAT), legalContracts(state, HUMAN_SEAT), rng);
      st.selectContract(c.contract, c.trump);
    } else await vi.advanceTimersByTimeAsync(50);
  }
  throw new Error("Sıra insana gelmedi");
}

function playFirstLegal(store: GameStore) {
  const { state } = store.getState().session!;
  const card = legalCards(state, HUMAN_SEAT)[0]!;
  store.getState().playCard(card);
  return card;
}

describe("eğitici mod: depo", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("eğitici mod kapalıyken koç hiç çalışmaz", async () => {
    const coach = vi.fn<CoachFn>(() => null);
    const store = makeStore(TRAINING_OFF, coach);
    store.getState().startGame({ selectionMode: "naturel", levels: ["easy", "easy", "easy"] });
    await untilHumanPlays(store);
    playFirstLegal(store);
    expect(coach).not.toHaveBeenCalled();
    expect(store.getState().advice).toBeNull();
    expect(store.getState().coachLog).toEqual([]);
  });

  it("koç gizliyken (yardımcılar açık) hiç çalışmaz, hamle kaydı tutulmaz; kayıttaki koç destekleri yok sayılır", async () => {
    const coach = vi.fn<CoachFn>(() => null);
    const store = makeStore(trainingWith({ moveRating: true, undo: true }, { study: "analysis" }), coach, memorySlot(), memoryStorage(), false);
    const { training } = store.getState();
    expect(training.supports).toMatchObject({ suggestion: false, moveRating: false, tracker: true, undo: true });
    expect(training.study).toBe("guided");
    store.getState().startGame({ selectionMode: "secmeli", levels: ["easy", "easy", "easy"] });
    await untilHumanPlays(store);
    playFirstLegal(store);
    expect(store.getState().undo).not.toBeNull();
    store.getState().updateTraining({ ...training, supports: { ...training.supports, suggestion: true } });
    expect(store.getState().training.supports.suggestion).toBe(false);
    expect(coach).not.toHaveBeenCalled();
    expect(store.getState().advice).toBeNull();
    expect(store.getState().coachLog).toEqual([]);
  });

  it("sıra insandayken öneri o ana ait anahtarla hazırlanır", async () => {
    const store = makeStore(trainingWith());
    store.getState().startGame({ selectionMode: "naturel", levels: ["easy", "easy", "easy"] });
    await untilHumanPlays(store);
    const { advice, session } = store.getState();
    expect(advice?.key).toBe(adviceKey(viewFor(session!.state, HUMAN_SEAT)));
    expect(advice?.advice.kind).toBe("card");
    const legal = legalCards(session!.state, HUMAN_SEAT);
    expect(legal).toContain((advice!.advice as Extract<Advice, { kind: "card" }>).best);
  });

  it("seçmeli düzende kontrat önerisi de verilir (öneri desteği açıkken)", async () => {
    const store = makeStore(trainingWith());
    store.getState().startGame({ selectionMode: "secmeli", levels: ["easy", "easy", "easy"] });
    // İlk seçen insan: kontrat önerisi.
    expect(store.getState().session!.state.phase).toBe("select");
    expect(store.getState().advice?.advice.kind).toBe("contract");
  });

  it.each([true, false])("oynanan kart derecelendirilir; hamle değerlendirmesi (%s) geri bildirimi açar/kapatır", async (moveRating) => {
    const store = makeStore(trainingWith({ moveRating }));
    store.getState().startGame({ selectionMode: "naturel", levels: ["easy", "easy", "easy"] });
    await untilHumanPlays(store);
    const card = playFirstLegal(store);
    const log = store.getState().coachLog;
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ card, handIndex: 0, trickIndex: 0 });
    expect(log[0]!.rating).not.toBeNull();
    expect(store.getState().moveFeedback !== null).toBe(moveRating);
  });

  it("öneri geç gelirse hamle sonradan derecelendirilir", async () => {
    const waiting: { request: CoachRequest; resolve(a: Advice | null): void }[] = [];
    const slow: CoachFn = (request) => new Promise((resolve) => waiting.push({ request, resolve }));
    const store = makeStore(trainingWith({ moveRating: true }), slow);
    store.getState().startGame({ selectionMode: "naturel", levels: ["easy", "easy", "easy"] });
    for (let i = 0; i < 500; i++) {
      const { state } = store.getState().session!;
      if (store.getState().heldTrick === null && state.phase === "play" && state.turn === HUMAN_SEAT) break;
      await vi.advanceTimersByTimeAsync(50);
    }
    playFirstLegal(store);
    expect(store.getState().coachLog[0]!.rating).toBeNull();
    const pending = waiting.find((w) => w.request.view.trickHistory.length === 0 && w.request.view.phase === "play")!;
    pending.resolve(quickCoach(pending.request) as Advice);
    await vi.advanceTimersByTimeAsync(0);
    expect(store.getState().coachLog[0]!.rating).not.toBeNull();
    expect(store.getState().moveFeedback).not.toBeNull();
  });

  it.each([true, false])("Geri al (%s): son kart ve ardından oynanan bot kartları geri alınır", async (undo) => {
    const store = makeStore(trainingWith({ undo }));
    store.getState().startGame({ selectionMode: "naturel", levels: ["easy", "easy", "easy"] });
    await untilHumanPlays(store);
    const before = store.getState().session!;
    playFirstLegal(store);
    await vi.advanceTimersByTimeAsync(200);
    expect(store.getState().undo !== null).toBe(undo);
    store.getState().undoMove();
    const after = store.getState().session!;
    if (undo) {
      expect(after.state).toEqual(before.state);
      expect(store.getState().coachLog).toEqual([]);
    } else {
      expect(after.state.hands[HUMAN_SEAT].length).toBe(12);
    }
  });

  it("hamle kaydı kayıttan devamda okunur, sonraki elde sıfırlanır", async () => {
    const slot = memorySlot();
    const storage = memoryStorage();
    const first = makeStore(trainingWith(), quickCoach, slot, storage);
    first.getState().startGame({ selectionMode: "naturel", levels: ["easy", "easy", "easy"] });
    await untilHumanPlays(first);
    playFirstLegal(first);
    first.getState().leaveTable();

    const second = makeStore(trainingWith(), quickCoach, slot, storage);
    second.getState().init();
    second.getState().continueGame();
    expect(second.getState().coachLog).toHaveLength(1);
    // Eli bitir: insan her seferinde ilk yasal kartı oynar.
    for (let i = 0; i < 500 && second.getState().session!.state.phase !== "handComplete"; i++) {
      const st = second.getState();
      const { state } = st.session!;
      if (st.heldTrick === null && state.phase === "play" && state.turn === HUMAN_SEAT) playFirstLegal(second);
      else await vi.advanceTimersByTimeAsync(50);
    }
    expect(second.getState().coachLog.length).toBeGreaterThan(1);
    await vi.advanceTimersByTimeAsync(2000);
    second.getState().nextHand();
    expect(second.getState().coachLog).toEqual([]);
  });

  it("koç hesabı tohumludur: aynı an aynı öneri", async () => {
    const store = makeStore(trainingWith());
    store.getState().startGame({ selectionMode: "naturel", levels: ["easy", "easy", "easy"] });
    await untilHumanPlays(store);
    const view = viewFor(store.getState().session!.state, HUMAN_SEAT);
    const request = { view, seed: 99 };
    const options = { samples: 4, selectionSamples: 2, timeBudgetMs: 0, thresholds: { good: 5, weak: 30, riskyPenaltyChance: 0.4, z: 2 } };
    expect(computeAdvice(request, options)).toEqual(computeAdvice(request, options));
  });
});

describe("koç anahtarı ve değerlendirme", () => {
  it("yeniden dağıtımda (el numarası aynı, kartlar farklı) öneri anahtarı değişir", () => {
    const store = makeStore(trainingWith());
    store.getState().startGame({ selectionMode: "naturel", levels: ["easy", "easy", "easy"] });
    const view = { ...viewFor(store.getState().session!.state, HUMAN_SEAT), phase: "play" as const, turn: HUMAN_SEAT };
    const key = adviceKey(view);
    expect(key).not.toBeNull();
    expect(adviceKey({ ...view, phase: "select", selector: HUMAN_SEAT })).not.toBe(adviceKey({ ...view, phase: "select", selector: HUMAN_SEAT, hand: view.hand.slice(1) }));
    const redealt = { ...view, hand: [...view.hand].reverse().map((c, i) => (i === 0 ? (c === "S2" ? "S3" : "S2") : c)) };
    expect(adviceKey(redealt)).not.toBe(key);
    expect(adviceKey({ ...view })).toBe(key);
  });

  it("eş kart oynanınca seçeneğin derecesini alır", () => {
    const advice: Advice = {
      kind: "card",
      best: "S10",
      options: [
        { card: "S10", equivalents: ["S7"], rating: "best", expected: -10, loss: 0, winChance: 0, penaltyChance: 0, reasons: [{ code: "WONT_WIN_TRICK", card: "S10", highest: "S12" }] },
        { card: "S14", equivalents: [], rating: "risky", expected: -60, loss: 50, winChance: 1, penaltyChance: 0.8, reasons: [{ code: "WINS_TRICK", card: "S14", certain: true, chance: 100 }] },
      ],
      facts: [],
      samples: 10,
    };
    const move: CoachMove = { key: "k", handIndex: 0, trickIndex: 1, card: "S7", best: null, rating: null, loss: 0, cardReasons: [], bestReasons: [] };
    expect(rateMove(move, advice)).toMatchObject({ rating: "best", best: "S10", loss: 0 });
    expect(rateMove({ ...move, card: "S14" }, advice)).toMatchObject({ rating: "risky", loss: 50 });
  });
});
