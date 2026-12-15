import { CLASSIC_RULES, createGame, viewFor, type PlayerView, type Seat } from "@king/engine";
import { describe, expect, it } from "vitest";
import type { OnlineState } from "../online/store";
import { cuesFor, onlineCuesFor } from "./feedbackCues";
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

describe("çevrimiçi masada ses ve titreşim", () => {
  const base = viewFor(createGame(CLASSIC_RULES, { seed: 4 }).state, 0);
  const app = (sound = true, vibration = true, screen: GameStoreState["screen"] = "online") =>
    ({ settings: { ...started().settings, sound, vibration }, screen }) as Pick<GameStoreState, "settings" | "screen">;
  const online = (view: PlayerView, patch: Partial<OnlineState> = {}, pending: Seat[] = [1]): OnlineState =>
    ({
      session: { code: "123456", token: "t", seat: 2 },
      game: { view, pending, wait: "turn", deadline: null },
      heldTrick: null,
      flash: null,
      ...patch,
    }) as unknown as OnlineState;
  const withPlays = (n: number, phase: PlayerView["phase"] = "play"): PlayerView =>
    ({ ...base, phase, currentTrick: { ...base.currentTrick, plays: Array.from({ length: n }, (_, i) => ({ seat: i, card: "S2" })) } }) as unknown as PlayerView;

  it("kart düşünce 'card', el toplanınca 'trick', sıra bana gelince 'turn'", () => {
    const a = online(withPlays(0));
    const b = online(withPlays(1));
    expect(onlineCuesFor(a, b, app()).sounds).toEqual(["card"]);
    const held = online(withPlays(1), { heldTrick: { plays: [], winner: 1, trickIndex: 0 } });
    expect(onlineCuesFor(b, held, app()).sounds).toContain("trick");
    const mine = online(withPlays(1), {}, [0]);
    expect(onlineCuesFor(b, mine, app()).sounds).toEqual(["turn"]);
    // El yerdeyken sıra bende olsa da çan çalmaz; el kalkınca çalar.
    const heldMine = online(withPlays(1), { heldTrick: { plays: [], winner: 1, trickIndex: 0 } }, [0]);
    expect(onlineCuesFor(b, heldMine, app()).sounds).not.toContain("turn");
    expect(onlineCuesFor(heldMine, mine, app()).sounds).toEqual(["turn"]);
  });

  it("bana ceza yazılınca 'penalty' + titreşim; başkasına yazılınca yalnız 'trick'", () => {
    const a = online(withPlays(0));
    const heldTrick = { plays: [], winner: 0, trickIndex: 0 };
    const mine = online(withPlays(0), { heldTrick, flash: { id: 1, deltas: [-30, 0, 0, 0] } } as Partial<OnlineState>);
    const cues = onlineCuesFor(a, mine, app());
    expect(cues.sounds).toContain("penalty");
    expect(cues.sounds).not.toContain("trick");
    expect(cues.vibration).not.toBeNull();
    const theirs = online(withPlays(0), { heldTrick, flash: { id: 1, deltas: [0, -30, 0, 0] } } as Partial<OnlineState>);
    expect(onlineCuesFor(a, theirs, app())).toEqual({ sounds: ["trick"], vibration: null });
  });

  it("ayar kapalıysa, başka ekrandaysa ya da oyuna yeni bağlanınca ses yok", () => {
    const a = online(withPlays(0));
    const b = online(withPlays(1), {}, [0]);
    expect(onlineCuesFor(a, b, app(false, false))).toEqual({ sounds: [], vibration: null });
    expect(onlineCuesFor(a, b, app(true, true, "menu"))).toEqual({ sounds: [], vibration: null });
    // Yeniden bağlanınca tam görüş gelir: kart sesi çalınmaz (sıra bendeyse çan çalar).
    const lobby = { ...a, game: null } as OnlineState;
    expect(onlineCuesFor(lobby, b, app()).sounds).toEqual(["turn"]);
  });
});
