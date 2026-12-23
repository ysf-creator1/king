import { MODULE_IDS, type Level, type ModuleId } from "@king/games";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTablesStore, decideJob, latestSaved, moduleOf, type TablesStore } from "./store";

const timing = () => ({ botMin: 10, botMax: 10, trickHold: 50 });
let seed = 3;
const random = () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;
const make = () => createTablesStore({ timing, random, storage: localStorage });

beforeEach(() => {
  localStorage.clear();
  seed = 3;
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

const LONG_THINKERS: ReadonlySet<ModuleId> = new Set(["dama", "satranc", "domino", "kastet", "kelimeDizme"]);

/** İnsanın yerine de karar vererek ilerler. */
async function drive(store: TablesStore, until: () => boolean, level: Level = "medium"): Promise<void> {
  for (let i = 0; i < 5000 && !until(); i++) {
    const { table, view } = store.getState();
    if (view?.phase === "roundOver") store.getState().nextRound();
    else if (table && moduleOf(table.game).acting(table.state).includes(0)) store.getState().act(decideJob({ game: table.game, view, level, seed: i }));
    // Gerçek zamanlı oyunda sıra beklenmez, süre akar.
    await vi.advanceTimersByTimeAsync(table && moduleOf(table.game).live ? 250 : 20);
  }
  expect(until()).toBe(true);
}

describe("yeni oyunlar deposu", () => {
  it("yarıda bırakılan maç istatistiğe 'yarım' diye yazılır; hamle yapılmadıysa yazılmaz", async () => {
    const store = make();
    store.getState().start("pisti");
    store.getState().start("pisti");
    expect(store.getState().results).toEqual([]);
    await drive(store, () => store.getState().table!.moved === true);
    store.getState().abandon();
    expect(make().getState().results).toEqual([expect.objectContaining({ game: "pisti", won: false, abandoned: true })]);
    store.getState().start("pisti");
    await drive(store, () => store.getState().table!.moved === true);
    store.getState().start("pisti");
    expect(store.getState().results.filter((r) => r.abandoned)).toHaveLength(2);
  });

  it.each(MODULE_IDS)("%s: botlar oynar, oyun kaydedilir, kaldığı yerden sürer, bitince kayıt silinir", { timeout: 20_000 }, async (game) => {
    // Çok düşünen oyunlar burada Kolay oynar: sınanan deponun akışı, botun gücü değil.
    const level: Level = LONG_THINKERS.has(game) ? "easy" : "hard";
    const human: Level = level === "easy" ? "easy" : "medium";
    const store = make();
    store.getState().setOptions(game, { level });
    store.getState().start(game);
    await drive(store, () => (store.getState().view!.events.at(-1)?.id ?? 0) > 8, human);
    store.getState().leave();
    expect(store.getState().table).toBeNull();

    const again = make();
    expect(latestSaved(again.getState().saved)!.game).toBe(game);
    again.getState().resume(game);
    expect(again.getState().view).toEqual(moduleOf(game).viewFor(store.getState().saved[game]!.state, 0));
    await drive(again, () => again.getState().view!.phase === "over", human);
    expect(again.getState().saved[game]).toBeUndefined();
    expect(make().getState().saved[game]).toBeUndefined();
    // Biten maç istatistiğe bir kez yazılır; silinebilir.
    const winners = again.getState().view!.winners ?? [];
    expect(make().getState().results).toEqual([expect.objectContaining({ game, won: winners.includes(0), level })]);
    again.getState().clearResults(game);
    expect(make().getState().results).toEqual([]);
  });

  it("masadan kalkınca botlar durur; geçersiz hamle yok sayılır; bırakınca kayıt silinir", async () => {
    const store = make();
    store.getState().start("okey");
    const before = store.getState().view;
    store.getState().act({ type: "finish", tile: 0 });
    expect(store.getState().view).toBe(before);
    store.getState().leave();
    await vi.advanceTimersByTimeAsync(1000);
    expect(store.getState().view).toBeNull();
    store.getState().resume("okey");
    store.getState().abandon();
    expect(store.getState().saved).toEqual({});
    expect(make().getState().saved).toEqual({});
  });

  it("varsayılan Zor; eski varsayılanla (Kolay) kayıtlı seviye bir kez Zor olur, sonra seçilen Kolay kalır", () => {
    localStorage.setItem("king.games.okey.options", '{"players":4,"level":"easy"}');
    localStorage.setItem("king.games.batak.options", '{"players":4,"level":"medium"}');
    localStorage.removeItem("king.games.hardDefault");
    expect(make().getState().options.okey.level).toBe("hard");
    expect(make().getState().options.batak.level).toBe("medium");
    expect(make().getState().options.tavla.level).toBe("hard");
    make().getState().setOptions("okey", { level: "easy" });
    expect(make().getState().options.okey.level).toBe("easy");
  });

  it("masa ayarları hatırlanır; bozuk kayıt varsayılana döner", () => {
    const store = make();
    const rules = { ...store.getState().options.okey.rules, startPoints: 10 };
    store.getState().setOptions("okey", { level: "medium", rules });
    expect(make().getState().options.okey).toEqual({ players: 4, level: "medium", rules });
    localStorage.setItem("king.games.okey.options", '{"players":9,"rules":{"startPoints":-1}}');
    localStorage.setItem("king.games.okey.table", '{"game":"okey","level":"easy","state":{}}');
    expect(make().getState().options.okey).toMatchObject({ players: 4, level: "hard", rules: { startPoints: 20 } });
    expect(make().getState().saved).toEqual({});
  });

  describe("gerçek zamanlı oyun (Kelime Yarışı)", () => {
    type Race = { stage: string; clock: number; question: number; found: ({ ms: number } | null)[]; gaveUp: boolean[] };
    const race = (store: TablesStore) => store.getState().view as unknown as Race;

    it("saat ben oynamasam da işler; süre dolunca kelime açılır, sonra sıradakine geçilir", async () => {
      const store = make();
      store.getState().start("kelimeYarisi");
      for (let i = 0; i < 70 && race(store).stage === "solve"; i++) await vi.advanceTimersByTimeAsync(1000);
      expect(race(store).stage).toBe("reveal");
      expect(race(store).found[0]).toBeNull();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(race(store).question).toBeGreaterThan(0);
    });

    it("masadan kalkınca saat durur, dönünce kaldığı yerden işler", async () => {
      const store = make();
      store.getState().start("kelimeYarisi");
      await vi.advanceTimersByTimeAsync(3000);
      store.getState().leave();
      await vi.advanceTimersByTimeAsync(600_000);
      store.getState().resume("kelimeYarisi");
      expect(race(store)).toMatchObject({ question: 0, stage: "solve" });
      expect(race(store).clock).toBeLessThan(4000);
    });

    it("geçince kalan botlar hızlanır: cevap bir dakika beklenmeden gelir", async () => {
      const store = make();
      store.getState().start("kelimeYarisi");
      store.getState().act({ type: "giveUp" });
      expect(race(store).gaveUp[0]).toBe(true);
      await vi.advanceTimersByTimeAsync(60_000 / 8 + 500);
      expect(race(store).question > 0 || race(store).stage === "reveal").toBe(true);
    });
  });
});
