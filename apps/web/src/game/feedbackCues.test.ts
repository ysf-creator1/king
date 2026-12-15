import { describe, expect, it } from "vitest";
import { cuesFor } from "./feedbackCues";
import { memorySlot } from "./saveSlot";
import { HUMAN_SEAT } from "./session";
import { createGameStore, type GameStoreState } from "./store";

function started(sound = true, vibration = true): GameStoreState {
  const store = createGameStore({ coach: () => null, slot: memorySlot(), seed: () => 11, settings: { speed: "normal", sound, vibration } });
  store.getState().startGame({ selectionMode: "secmeli", levels: ["easy", "easy", "easy"] });
  return store.getState();
}

describe("ses ve titreşim işaretleri", () => {
  it("kart düşünce 'card', el toplanınca 'trick'", () => {
    const st = started();
    const s0 = st.session!;
    const s1 = { ...st, session: { ...s0, state: { ...s0.state, currentTrick: { ...s0.state.currentTrick, plays: [{ seat: 1, card: "S2" }] } } } } as unknown as GameStoreState;
    expect(cuesFor(st, s1).sounds).toContain("card");
    const held = { ...s1, heldTrick: { plays: [], winner: 1, trickIndex: 0 } } as unknown as GameStoreState;
    expect(cuesFor(s1, held).sounds).toContain("trick");
  });

  it("sana ceza yazılınca 'penalty' ve titreşim; ayar kapalıysa hiçbiri", () => {
    const st = started();
    const deltas = [0, 0, 0, 0];
    deltas[HUMAN_SEAT] = -30;
    const next = { ...st, flash: { id: 99, deltas }, heldTrick: { plays: [], winner: HUMAN_SEAT, trickIndex: 0 } } as unknown as GameStoreState;
    const cues = cuesFor(st, next);
    expect(cues.sounds).toContain("penalty");
    expect(cues.sounds).not.toContain("trick");
    expect(cues.vibration).not.toBeNull();

    const quiet = started(false, false);
    expect(cuesFor(quiet, { ...quiet, flash: { id: 99, deltas }, heldTrick: next.heldTrick } as unknown as GameStoreState)).toEqual({ sounds: [], vibration: null });
  });

  it("sıra sana geçince 'turn'; masada değilken ses yok", () => {
    const st = started();
    const s = st.session!;
    const notMine = { ...st, session: { ...s, state: { ...s.state, phase: "play", turn: (HUMAN_SEAT + 1) % 4 } } } as unknown as GameStoreState;
    const mine = { ...st, session: { ...s, state: { ...s.state, phase: "play", turn: HUMAN_SEAT } } } as unknown as GameStoreState;
    expect(cuesFor(notMine, mine).sounds).toContain("turn");
    expect(cuesFor(notMine, { ...mine, screen: "settings" }).sounds).toEqual([]);
  });
});
