import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { strings } from "../i18n";
import { createTablesStore } from "../tables/store";
import { localStorageSlot, SAVE_KEY } from "./saveSlot";
import { createGameStore } from "./store";
import { attachUnfinishedCleanup, UNFINISHED_TTL_MS, wipeUnfinishedOnce } from "./unfinished";

const START = 1_800_000_000_000;
let clock = START;
const now = () => clock;
const king = () => {
  const store = createGameStore({ coach: () => null, slot: localStorageSlot(SAVE_KEY, localStorage), now, seed: () => 5, settings: { speed: "normal" } });
  store.getState().init();
  return store;
};
const tables = () => createTablesStore({ timing: () => ({ botMin: 1e6, botMax: 1e6, trickHold: 10 }), random: () => 0.3, now, storage: localStorage });

/** Yarım bir King ve iki yarım masa (Okey'de hamle yapılmış sayılır). */
function leaveUnfinished() {
  const game = king();
  game.getState().startGame({ selectionMode: "secmeli", levels: ["easy", "easy", "easy"] });
  game.getState().leaveTable();
  const others = tables();
  for (const id of ["okey", "pisti"] as const) others.getState().start(id);
  others.getState().leave();
  const okey = JSON.parse(localStorage.getItem("king.games.okey.table")!) as object;
  localStorage.setItem("king.games.okey.table", JSON.stringify({ ...okey, moved: true }));
}

beforeEach(() => {
  localStorage.clear();
  clock = START;
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("yarım kalan oyunların ömrü", () => {
  it("süre dolmadan kayıt durur, dolunca açılışta silinir; kayıp yazılmaz", () => {
    leaveUnfinished();
    clock = START + UNFINISHED_TTL_MS;
    expect(king().getState().saved).not.toBeNull();
    expect(Object.keys(tables().getState().saved).sort()).toEqual(["okey", "pisti"]);

    clock += 1000;
    expect(king().getState().saved).toBeNull();
    const after = tables().getState();
    expect(after.saved).toEqual({});
    expect(after.results).toEqual([]);
    for (const key of [SAVE_KEY, "king.coachLog.v2", "king.games.okey.table", "king.games.pisti.table"]) expect(localStorage.getItem(key)).toBeNull();
  });

  it("uygulama açık beklerken süresi dolan, öne gelince silinir; masada açık oyun kalır", () => {
    leaveUnfinished();
    const [game, others] = [king(), tables()];
    const detach = attachUnfinishedCleanup(game, others);
    game.getState().continueGame();
    others.getState().resume("okey");
    clock += UNFINISHED_TTL_MS + 1000;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(game.getState().session).not.toBeNull();
    expect(game.getState().saved).not.toBeNull();
    expect(Object.keys(others.getState().saved)).toEqual(["okey"]);
    expect(localStorage.getItem("king.games.pisti.table")).toBeNull();

    game.getState().leaveTable();
    others.getState().leave();
    document.dispatchEvent(new Event("visibilitychange"));
    expect(game.getState().saved).toBeNull();
    expect(others.getState().saved).toEqual({});
    expect(others.getState().results).toEqual([]);
    detach();
  });

  it("yeni sürümün ilk açılışında bütün yarım oyunlar bir kez silinir, başka kayda dokunulmaz", () => {
    leaveUnfinished();
    localStorage.setItem("king.games.results", "[]");
    const options = '{"players":4,"level":"medium"}';
    localStorage.setItem("king.games.okey.options", options);
    wipeUnfinishedOnce(localStorage);
    expect(king().getState().saved).toBeNull();
    expect(tables().getState().saved).toEqual({});
    expect(localStorage.getItem("king.games.results")).toBe("[]");
    expect(localStorage.getItem("king.games.okey.options")).toBe(options);

    leaveUnfinished();
    wipeUnfinishedOnce(localStorage);
    expect(king().getState().saved).not.toBeNull();
    expect(Object.keys(tables().getState().saved)).toHaveLength(2);
  });

  it("ekrandaki süre gerçek süreyle aynı", () => {
    const text = `${UNFINISHED_TTL_MS / 3_600_000} saat`;
    expect(strings.menu.otherSavedHint).toContain(text);
    expect(strings.tables.leaveTableHint).toContain(text);
    expect(strings.tableMenu.toMenuHint).toContain(text);
  });
});
