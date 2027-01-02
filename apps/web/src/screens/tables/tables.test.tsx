import { createRandom } from "@king/engine";
import { ALPHABET, GAME_MODULES, MODULE_IDS, KINDS, kindFrom, type OkeyState, type PapazState, type YuzBirState, type YuzBirView } from "@king/games";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../App";
import { memorySlot } from "../../game/saveSlot";
import { DEFAULT_TRAINING, PRESETS, type TrainingSettings } from "../../game/training";
import { createGameStore } from "../../game/store";
import { GameStoreProvider } from "../../game/useGame";
import { cardName, format, strings } from "../../i18n";
import { createTablesStore, moduleOf, type TablesStore } from "../../tables/store";
import { TablesStoreProvider } from "../../tables/useTables";
import { fieldText } from "./fieldText";
import { gameInfo } from "../../games/catalog";
import { ruleLines } from "./GameRules";
import { layable } from "./yuzbir/YuzBirBoard";

const t = strings.gameMenu;
const button = (name: string | RegExp) => screen.getByRole("button", { name });

function setup(prepare?: (tables: TablesStore) => void, training?: TrainingSettings) {
  const store = createGameStore({ coach: () => null, slot: memorySlot(), seed: () => 5, ...(training ? { training } : {}) });
  const tables = createTablesStore({ timing: () => ({ botMin: 5, botMax: 5, trickHold: 10 }), random: () => 0.3 });
  prepare?.(tables);
  render(
    <GameStoreProvider store={store}>
      <TablesStoreProvider store={tables}>
        <App />
      </TablesStoreProvider>
    </GameStoreProvider>,
  );
  return { store, tables };
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

/** Eli bitmeye hazır bir Okey masası: 14 taşlık perler + atılacak bir taş, sıra oyuncuda. `ready` false: bir taş eksik. */
function readyToFinish(scores = [20, 20, 20, 20], ready = true) {
  const run = (color: number, from: number, n: number) => Array.from({ length: n }, (_, i) => kindFrom(color, from + i));
  const hand = [...run(0, 1, 5), ...run(1, 3, 5), ...run(2, 6, 3), ready ? kindFrom(2, 9) : kindFrom(3, 8), kindFrom(3, 13)];
  const game = GAME_MODULES.okey;
  const state = game.create({ startPoints: 20, showIndicator: false, pairsFinish: true, doubleFinish: true }, 4, 1);
  const used = new Set(hand);
  // Dağınık sıra: rakiplerin eli hazır seri olmasın.
  const spare = Array.from({ length: 106 }, (_, i) => (i * 37) % 106).filter((x) => !used.has(x));
  const next: OkeyState = {
    ...state,
    scores,
    turn: 0,
    step: "discard",
    indicator: kindFrom(3, 1) + 53,
    hands: [hand, spare.slice(0, 14), spare.slice(14, 28), spare.slice(28, 42)],
    pile: spare.slice(42, 80).filter((x) => x !== kindFrom(3, 1) + 53),
  };
  localStorage.setItem("king.games.okey.table", JSON.stringify({ game: "okey", state: next, players: 4, level: "easy", savedAt: Date.now() }));
}

describe("yeni oyunların ekranları", () => {
  it.each(MODULE_IDS)("%s: oyun sayfası, kurallar, ayarlar ve masa açılır; geri oyun sayfasına döner", (game) => {
    const { store, tables } = setup();
    act(() => store.getState().openGame(game));
    expect(screen.getByRole("heading", { name: strings.games[game].name })).toBeInTheDocument();

    fireEvent.click(button(t.rules));
    for (const section of strings.gameRules[game]) expect(screen.getByRole("heading", { name: section.title })).toBeInTheDocument();
    fireEvent.click(button(strings.app.back));

    fireEvent.click(button(t.tableSettings));
    for (const field of moduleOf(game).fields) {
      const text = fieldText(game, field.key);
      expect(text.name).not.toBe(field.key);
      expect(screen.getByText(text.name)).toBeInTheDocument();
    }
    if (gameInfo(game).chance) expect(screen.queryByRole("radio", { name: strings.difficulty.hard })).toBeNull();
    else {
      fireEvent.click(screen.getByRole("radio", { name: strings.difficulty.hard }));
      expect(tables.getState().options[game].level).toBe("hard");
    }
    fireEvent.click(button(strings.app.back));

    fireEvent.click(button(new RegExp(`^${t.play}`)));
    expect(store.getState().screen).toBe("play");
    expect(screen.getByTestId("module-table")).toHaveAttribute("data-game", game);

    // Menüden Ayarlar'a gidip dönünce aynı oyun sürer.
    const before = tables.getState().table;
    fireEvent.click(button(strings.table.menu));
    fireEvent.click(button(new RegExp(`^${strings.tableMenu.settings}`)));
    expect(tables.getState().table).toBeNull();
    fireEvent.click(button(strings.app.back));
    expect(tables.getState().table!.state).toEqual(before!.state);

    fireEvent.click(button(strings.table.menu));
    fireEvent.click(button(new RegExp(`^${strings.tables.leaveTable}`)));
    expect(store.getState().screen).toBe("game");
    expect(button(new RegExp(strings.menu.continueTitle))).toBeInTheDocument();
  });

  it("Batak sayfası: tür Oyna'nın üstünde seçilir, eşli ihaleyi 8'e çeker, Oyna'nın altında yazar", () => {
    const { store, tables } = setup();
    act(() => store.getState().openGame("batak"));
    fireEvent.click(screen.getByRole("radio", { name: "Eşli" }));
    expect(tables.getState().options.batak.rules).toMatchObject({ mode: "partners", minBid: 8 });
    expect(screen.getByRole("button", { name: /^Oyna/ })).toHaveTextContent("Eşli · 10 el");
  });

  it("Batak: sıra rakipteyken karta dokununca kart kuralı değil, sıranın onda olmadığı yazar", () => {
    const game = GAME_MODULES.batak;
    const rules = Object.fromEntries(game.fields.map((f) => [f.key, f.fallback])) as never;
    const start = game.create(rules, 4, 3);
    // Koz kupa, ihale sağdakinde ve ilk kartı o atacak: yerde kart yok, "koz kırılmadan" denebilecek an.
    const state = { ...start, step: "play", declarer: 1, contract: 6, trump: "H", turn: 1, trick: [], bids: [0, 6, 0, 0] };
    localStorage.setItem("king.games.batak.table", JSON.stringify({ game: "batak", state, players: 4, level: "easy", savedAt: Date.now() }));
    const { store } = setup();
    act(() => store.getState().openGame("batak"));
    fireEvent.click(button(new RegExp(strings.menu.continueTitle)));
    fireEvent.click(within(screen.getByRole("group", { name: strings.table.yourHand })).getAllByRole("button")[0]!);
    expect(screen.getByText(strings.illegal.notYourTurn)).toBeInTheDocument();
    for (const wrong of [strings.illegal.noTrumpLead, strings.illegal.followSuit]) expect(screen.queryByText(wrong)).toBeNull();
  });

  it("Batak ayarları: eşli ihaleyi 8'e çeker, koz maçada en düşük ihale gizlenir", () => {
    const { store, tables } = setup();
    act(() => store.getState().openGame("batak"));
    fireEvent.click(button(t.tableSettings));
    const mode = fieldText("batak", "mode");
    const minBid = fieldText("batak", "minBid");
    const choose = (option: string) => {
      fireEvent.click(button(new RegExp(`^${mode.name}`)));
      fireEvent.click(screen.getByRole("radio", { name: option }));
    };
    choose(strings.gameFields.batak.mode.options.partners);
    expect(tables.getState().options.batak.rules).toMatchObject({ mode: "partners", minBid: 8 });
    expect(screen.getByText(minBid.name)).toBeInTheDocument();
    choose(strings.gameFields.batak.mode.options.spades);
    expect(tables.getState().options.batak.rules).toMatchObject({ mode: "spades", minBid: 8 });
    expect(screen.queryByText(minBid.name)).toBeNull();
    choose(strings.gameFields.batak.mode.options.auction);
    expect(tables.getState().options.batak.rules).toMatchObject({ mode: "auction", minBid: 5 });
    expect(screen.getByText(minBid.name)).toBeInTheDocument();
    expect(screen.getByText(strings.tables.level)).toBeInTheDocument();
  });

  it("çevrimiçi oda kurarken masa ayarlarında seviye ve kişi sayısı yok, kurallar var", () => {
    const { store } = setup();
    act(() => {
      store.getState().openGame("batak");
      store.getState().openScreen("online");
      store.getState().openScreen("gameSettings");
    });
    expect(screen.queryByText(strings.tables.level)).toBeNull();
    expect(screen.queryByText(strings.tables.players)).toBeNull();
    expect(screen.getByText(fieldText("batak", "mode").name)).toBeInTheDocument();
  });

  it("turnuva tavlasında bilgisayar katlayınca Kabul et ve Pes et çıkar; kabul edince sıra ona döner", () => {
    const base = GAME_MODULES.turnuvaTavla.create({ matchTo: 3, crawford: true, backgammon: true }, 2, 1);
    const state = { ...base, phase: "play" as const, turn: 1, step: "roll" as const, dice: [], opening: null, cube: { value: 1, owner: null, offer: 1, crawford: false } };
    localStorage.setItem("king.games.turnuvaTavla.table", JSON.stringify({ game: "turnuvaTavla", state, players: 2, level: "hard", savedAt: Date.now() }));
    const { store, tables } = setup();
    act(() => store.getState().resumeTable("turnuvaTavla"));
    expect(button(format(strings.tavla.drop, { n: 1 }))).toBeEnabled();
    fireEvent.click(button(format(strings.tavla.take, { n: 2 })));
    expect(tables.getState().view).toMatchObject({ turn: 1, cube: { value: 2, owner: 0, offer: null } });
  });

  describe("tavla tahtası", () => {
    const mk = (points: Record<number, number>) => Array.from({ length: 26 }, (_, i) => points[i] ?? 0);
    const open = (dice: number[], settings: object = {}) => {
      const base = GAME_MODULES.tavla.create({ matchTo: 3, mars: true, hitRun: false }, 2, 1);
      const sides = [mk({ 24: 2, 13: 5, 8: 3, 6: 5 }), mk({ 24: 2, 13: 5, 8: 3, 6: 5 })];
      const state = { ...base, phase: "play" as const, turn: 0, step: "move" as const, dice, opening: null, sides };
      localStorage.setItem("king.games.tavla.table", JSON.stringify({ game: "tavla", state, players: 2, level: "easy", savedAt: Date.now() }));
      const { store } = setup();
      act(() => {
        store.getState().updateSettings({ speed: "instant", tavlaConfirm: true, ...settings });
        store.getState().resumeTable("tavla");
      });
    };
    const point = (n: number) => within(screen.getByRole("group", { name: strings.tavla.board })).getByRole("button", { name: new RegExp(`^${n}\\. hane`) });

    it("tek dokunuş: büyük zar oynanır; zarlara dokununca küçük öne geçer; Geri al geri alır", () => {
      open([2, 5]);
      fireEvent.click(point(13));
      expect(point(8)).toHaveAccessibleName(/4 senin pulun/);
      fireEvent.click(button(strings.tavla.undo));
      expect(point(8)).toHaveAccessibleName(/3 senin pulun/);
      fireEvent.click(button(format(strings.tavla.diceFirst, { n: 5, other: 2 })));
      fireEvent.click(point(13));
      expect(point(11)).toHaveAccessibleName(/1 senin pulun/);
      // Kalan zar 5: aynı pul 6. haneye.
      fireEvent.click(point(11));
      expect(point(6)).toHaveAccessibleName(/6 senin pulun/);
      expect(button(strings.tavla.confirm)).toBeEnabled();
    });

    it("tek dokunuş: büyük zar oynanamıyorsa küçük oynanır; çiftte zar sırası düğmesi yok", () => {
      open([5, 1]);
      fireEvent.click(point(6));
      expect(point(5)).toHaveAccessibleName(/1 senin pulun/);
      expect(point(6)).toHaveAccessibleName(/4 senin pulun/);
    });

    it("dokun-seç: önce pul, sonra yer; iki zar birden ve alttaki düğmeler", () => {
      open([2, 3], { tavlaMoves: "air" });
      fireEvent.click(point(13));
      expect(point(13)).toHaveAccessibleName(new RegExp(strings.tavla.picked));
      expect(point(11)).toHaveAccessibleName(new RegExp(strings.tavla.canGo));
      expect(point(8)).toHaveAccessibleName(/iki zarla/);
      expect(button(format(strings.tavla.moveTo, { n: 11, die: 2 }))).toBeEnabled();
      fireEvent.click(point(8));
      expect(point(8)).toHaveAccessibleName(/4 senin pulun/);
      expect(button(strings.tavla.confirm)).toBeEnabled();
    });
  });

  describe("tavlada sonucu kesinleşen oyun", () => {
    const mk = (points: Record<number, number>) => Array.from({ length: 26 }, (_, i) => points[i] ?? 0);
    /** Kaybeden `seat`: sekiz pulu evinin dışında, karşısının 1. hanede dört pulu kaldı (mars kesin). */
    const settled = (seat: number, onCreate?: (tables: TablesStore) => void) => {
      const base = GAME_MODULES.tavla.create({ matchTo: 5, mars: true, hitRun: false }, 2, 1);
      const sides = [mk({ 1: 4, 0: 11 }), mk({ 1: 4, 0: 11 })];
      sides[seat] = mk({ 12: 8, 6: 7 });
      const state = { ...base, turn: seat, step: "roll" as const, dice: [], opening: null, sides, ending: { seat, kind: "mars" as const, points: 2, answer: null } };
      localStorage.setItem("king.games.tavla.table", JSON.stringify({ game: "tavla", state, players: 2, level: "easy", savedAt: Date.now() }));
      const made = setup(onCreate);
      act(() => made.store.getState().resumeTable("tavla"));
      return made;
    };
    const e = strings.tavla.ending;

    it("kaybedene sorulur, zar atılamaz; Evet oyunu bitirir", async () => {
      const { tables } = settled(0);
      const ask = screen.getByRole("alertdialog", { name: e.ask.mars });
      expect(within(ask).getByRole("button", { name: e.yes })).toHaveFocus();
      expect(screen.queryByRole("button", { name: strings.tavla.rollButton })).toBeNull();
      fireEvent.click(button(e.yes));
      expect(tables.getState().view).toMatchObject({ phase: "roundOver", scores: [0, 2] });
      expect(screen.queryByRole("alertdialog")).toBeNull();
      await act(() => vi.advanceTimersByTimeAsync(3000));
      expect(within(screen.getByRole("dialog")).getByText(strings.tables.notes.concededMe)).toBeInTheDocument();
    });

    it("Hayır: soru kapanır, oyun sürer", () => {
      const { tables } = settled(0);
      fireEvent.click(button(e.no));
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(tables.getState().view).toMatchObject({ phase: "play", turn: 0 });
      expect(button(strings.tavla.rollButton)).toBeEnabled();
    });

    it("kazanana erken zafer yazılır; bilgisayar oyunu bitirir", async () => {
      const { tables } = settled(1);
      expect(screen.getByText(e.sure.mars)).toBeInTheDocument();
      expect(screen.queryByRole("alertdialog")).toBeNull();
      await act(() => vi.advanceTimersByTimeAsync(3000));
      expect(tables.getState().view).toMatchObject({ phase: "roundOver", scores: [2, 0] });
      expect(screen.queryByText(e.sure.mars)).toBeNull();
    });
  });

  describe("tavlada pes etme", () => {
    const mk = (points: Record<number, number>) => Array.from({ length: 26 }, (_, i) => points[i] ?? 0);
    const ahead = mk({ 1: 2, 2: 2, 0: 11 });
    const behind = mk({ 6: 5, 5: 5, 4: 2, 0: 3 });
    const open = (mine: number[], theirs: number[], patch: object = {}) => {
      const base = GAME_MODULES.tavla.create({ matchTo: 5, mars: true, hitRun: false }, 2, 1);
      const state = { ...base, turn: 0, step: "roll" as const, dice: [], opening: null, sides: [mine, theirs], ...patch };
      localStorage.setItem("king.games.tavla.table", JSON.stringify({ game: "tavla", state, players: 2, level: "easy", savedAt: Date.now() }));
      const made = setup();
      act(() => made.store.getState().resumeTable("tavla"));
      return made;
    };
    const r = strings.tavla.resign;
    const resign = () => screen.queryByRole("button", { name: strings.tables.resign });

    it("düğme oyunun başında yok, biri pul toplayınca var; kendisi pes eder", () => {
      const { tables } = open(behind, ahead);
      fireEvent.click(resign()!);
      const sheet = screen.getByRole("dialog", { name: r.title });
      expect(within(sheet).getByText(format(r.loses, { n: 1 }))).toBeInTheDocument();
      fireEvent.click(within(sheet).getByRole("button", { name: new RegExp(r.mine) }));
      expect(tables.getState().view).toMatchObject({ phase: "roundOver", scores: [0, 1] });
    });

    it("oyunun başında düğme yok", () => {
      open(mk({ 24: 2, 13: 5, 8: 3, 6: 5 }), mk({ 24: 2, 13: 5, 8: 3, 6: 5 }));
      expect(button(strings.tavla.rollButton)).toBeEnabled();
      expect(resign()).toBeNull();
    });

    it("teklif: bilgisayar beklenirken zar atılamaz; umudu yoksa pes eder", async () => {
      const { tables } = open(ahead, behind);
      fireEvent.click(resign()!);
      fireEvent.click(screen.getByRole("button", { name: /pes etsin/ }));
      expect(screen.getByText(r.sent)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: strings.tavla.rollButton })).toBeNull();
      await act(() => vi.advanceTimersByTimeAsync(1500));
      expect(tables.getState().view).toMatchObject({ phase: "roundOver", scores: [1, 0] });
    });

    it("teklif reddedilince oyun sürer; aynı turda yeniden teklif edilemez, pes edilebilir", async () => {
      const { tables } = open(behind, ahead);
      fireEvent.click(resign()!);
      fireEvent.click(screen.getByRole("button", { name: /pes etsin/ }));
      await act(() => vi.advanceTimersByTimeAsync(3000));
      expect(tables.getState().view).toMatchObject({ phase: "play", turn: 0, scores: [0, 0] });
      expect(button(strings.tavla.rollButton)).toBeEnabled();
      fireEvent.click(resign()!);
      expect(screen.getByRole("button", { name: /pes etsin/ })).toBeDisabled();
      expect(screen.getByText(r.refused)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: new RegExp(r.mine) })).toBeEnabled();
    });

    it("teklif bana gelince sorulur: Hayır oyunu sürdürür, Evet bitirir", () => {
      const asked = { turn: 1, resign: { seat: 0, by: 1, kind: "won", points: 1, answer: null } };
      const first = open(behind, ahead, asked);
      const ask = screen.getByRole("alertdialog");
      expect(within(ask).getByRole("button", { name: r.no })).toHaveFocus();
      fireEvent.click(button(r.no));
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(first.tables.getState().view).toMatchObject({ phase: "play", scores: [0, 0], resign: { answer: "no" } });
      cleanup();
      const second = open(behind, ahead, asked);
      fireEvent.click(button(format(r.yes, { n: 1 })));
      expect(second.tables.getState().view).toMatchObject({ phase: "roundOver", scores: [0, 1] });
    });
  });

  it("tahta ayarları: tavla ve turnuvanın masa ayarlarında; çevrimiçi oda kurarken ve başka oyunda yok", () => {
    const { store } = setup();
    act(() => store.getState().openGame("turnuvaTavla"));
    fireEvent.click(button(t.tableSettings));
    fireEvent.click(screen.getByRole("radio", { name: strings.tavlaLook.skins.tile }));
    fireEvent.click(screen.getByRole("radio", { name: strings.tavlaLook.diceModes.cup }));
    fireEvent.click(screen.getByRole("radio", { name: strings.tavlaLook.moveModes.slide }));
    fireEvent.click(screen.getByRole("radio", { name: strings.tavlaLook.targetModes.glow }));
    fireEvent.click(screen.getByRole("switch", { name: strings.tavlaLook.names }));
    expect(store.getState().settings).toMatchObject({ tavlaSkin: "tile", tavlaDice: "cup", tavlaMoves: "slide", tavlaTargets: "glow", tavlaNames: false });
    act(() => {
      store.getState().openScreen("online");
      store.getState().openScreen("gameSettings");
    });
    expect(screen.queryByText(strings.tavlaLook.skin)).toBeNull();
    act(() => {
      store.getState().openGame("kizTavlasi");
      store.getState().openScreen("gameSettings");
    });
    expect(screen.queryByText(strings.tavlaLook.skin)).toBeNull();
  });

  it("3-5-8 gömme: dört kart tek dokunuşla seçilir, bırakılabilir, Göm hepsini gömer", () => {
    const game = GAME_MODULES.ucBesSekiz;
    let state = null as ReturnType<typeof game.create> | null;
    for (let seed = 1; seed < 50 && state === null; seed++) {
      let st = game.create({ rounds: 3, exchange: true }, 3, seed);
      const random = createRandom(seed);
      for (let i = 0; i < 20 && game.phase(st) === "play"; i++) {
        const v = game.viewFor(st, 0);
        if (v.step === "discard" && v.turn === 0) {
          state = st;
          break;
        }
        const seat = game.acting(st)[0]!;
        st = game.apply(st, seat, game.decide(game.viewFor(st, seat), "easy", random));
      }
    }
    localStorage.setItem("king.games.ucBesSekiz.table", JSON.stringify({ game: "ucBesSekiz", state, players: 3, level: "easy", savedAt: Date.now() }));
    const { store, tables } = setup();
    act(() => store.getState().resumeTable("ucBesSekiz"));
    const hand = () => within(screen.getByRole("group", { name: strings.table.yourHand })).getAllByRole("button");
    const bury = () => screen.getByRole("button", { name: /^Göm/ });
    expect(hand()).toHaveLength(20);
    for (const i of [0, 1, 2, 3, 4]) fireEvent.click(hand()[i]!);
    // Beşinci seçilmez; birini bırakıp başkası seçilebilir.
    expect(bury()).toHaveAccessibleName(format(strings.ucBesSekiz.bury, { n: 4, of: 4 }));
    fireEvent.click(hand()[0]!);
    expect(bury()).toBeDisabled();
    fireEvent.click(hand()[5]!);
    const chosen = [1, 2, 3, 5].map((i) => hand()[i]!.getAttribute("data-card"));
    fireEvent.click(bury());
    const view = tables.getState().view as unknown as { hand: string[]; step: string };
    expect(view.hand).toHaveLength(16);
    expect(view.hand.some((card) => chosen.includes(card))).toBe(false);
    expect(view.step).toBe("play");
  });

  it("masa menüsünden ana menüye dönülür; oyun kayıtlı kalır", () => {
    const { store, tables } = setup();
    act(() => store.getState().openGame("pisti"));
    fireEvent.click(button(new RegExp(`^${t.play}`)));
    fireEvent.click(button(strings.table.menu));
    fireEvent.click(button(new RegExp(`^${strings.tableMenu.toMenu}`)));
    expect(store.getState()).toMatchObject({ screen: "menu", screenStack: [] });
    expect(tables.getState().saved.pisti).toBeDefined();
    expect(button(new RegExp(strings.menu.continueTitle))).toBeInTheDocument();
  });

  it("ana ekranda Devam et en son oynanan oyunu açar; Yeni oyun önce sorar; bırakınca kayıt silinir", () => {
    const { store, tables } = setup((x) => {
      x.getState().start("okey");
      x.getState().leave();
    });
    fireEvent.click(button(new RegExp(strings.menu.continueTitle)));
    expect(store.getState()).toMatchObject({ screen: "play", gameId: "okey" });
    act(() => store.getState().closeScreen());
    expect(store.getState().screen).toBe("game");
    fireEvent.click(button(t.newGame));
    expect(tables.getState().table).toBeNull();
    fireEvent.click(button(strings.tables.startNew));
    expect(store.getState().screen).toBe("play");

    fireEvent.click(button(strings.table.menu));
    fireEvent.click(button(strings.tableMenu.abandon));
    fireEvent.click(button(strings.tableMenu.abandonYes));
    expect(tables.getState().saved).toEqual({});
    expect(button(new RegExp(`^${t.play}`))).toBeInTheDocument();
  });
});

describe("101 masası", () => {
  const run = (color: number, from: number, n: number) => Array.from({ length: n }, (_, i) => kindFrom(color, from + i));
  /** Gösterge mavi 5 (okey mavi 6), sıra oyuncuda. */
  function seed(hand: number[], patch: Partial<YuzBirState> = {}, training: TrainingSettings = { ...DEFAULT_TRAINING, ...PRESETS.beginner }) {
    const game = GAME_MODULES.yuzBir;
    const state = game.create({ rounds: 5, tilePenalty: true, rising: false, partners: false }, 4, 1);
    const onTable = (patch.table ?? []).flatMap((m) => m.tiles);
    const spare = Array.from({ length: 106 }, (_, i) => (i * 37) % 106).filter((x) => !hand.includes(x) && !onTable.includes(x) && x !== kindFrom(1, 5));
    const next = { ...state, turn: 0, step: "play", indicator: kindFrom(1, 5), hands: [hand, spare.slice(0, 21), spare.slice(21, 42), spare.slice(42, 63)], pile: spare.slice(63), ...patch };
    localStorage.setItem("king.games.yuzBir.table", JSON.stringify({ game: "yuzBir", state: next, players: 4, level: "easy", savedAt: Date.now() }));
    const made = setup(undefined, training);
    act(() => made.store.getState().resumeTable("yuzBir"));
    return made;
  }
  const rack = () => within(screen.getByRole("group", { name: strings.tiles.rack }));
  const tables = strings.yuzBir;

  it("Aç düğmesi eldeki sayıyı gösterir; yetince renklenir, perler yere iner", () => {
    const made = seed([...run(0, 10, 4), ...run(2, 10, 4), ...run(3, 4, 3), kindFrom(0, 1), kindFrom(1, 9), kindFrom(2, 2), kindFrom(3, 12)]);
    expect(screen.getByTestId("counter")).toHaveTextContent("107 / 101");
    expect(button(`${tables.openShort} 107 / 101`)).not.toHaveAttribute("aria-disabled");
    fireEvent.click(button(`${tables.openShort} 107 / 101`));
    // Açınca sayaç biter, düğme kalkar.
    expect(screen.queryByTestId("counter")).toBeNull();
    expect(made.tables.getState().view).toMatchObject({ opened: ["melds", null, null, null] });
    expect(within(screen.getByRole("list", { name: tables.table })).getAllByRole("img")).toHaveLength(3);
    expect(rack().getAllByRole("button")).toHaveLength(4);
    expect(screen.getByText(format(strings.tables.events.openMe, { n: 107 }))).toBeInTheDocument();
  });

  /** Istakayı elle dizilmiş gibi açar (3×10). */
  const placed = (rows: (number | null)[][]) => {
    const slots = rows.flatMap((r) => [...r, ...Array.from({ length: 10 - r.length }, () => null)]);
    return { hand: slots.filter((x) => x !== null), view: { okey: kindFrom(1, 6) } as YuzBirView, slots };
  };

  it("perin yanına değen taş sayacı bozmaz; puanlar per per bilinir", () => {
    const { view, slots } = placed([[...run(2, 8, 3), kindFrom(3, 8), kindFrom(3, 13)], [kindFrom(0, 2), ...run(0, 10, 4)], []]);
    expect(layable(view, slots, 10)).toMatchObject({ melds: [run(2, 8, 3), run(0, 10, 4)], values: [27, 46], points: 73 });
  });

  it("çiftler: araya başka taş karışsa da aynı komşular sayılır, okey kendiliğinden eş olmaz", () => {
    const pair = (color: number, n: number) => [kindFrom(color, n), kindFrom(color, n) + 53];
    const okey = kindFrom(1, 6);
    const { view, slots } = placed([[...pair(0, 3), kindFrom(2, 9), ...pair(3, 12)], [okey, kindFrom(2, 1), kindFrom(0, 9)], [okey + 53, kindFrom(3, 2)]]);
    expect(layable(view, slots, 10).pairs).toEqual([pair(0, 3), pair(3, 12), [okey + 53, kindFrom(3, 2)]]);
  });

  it("ıstakada sayılan perlerin altında puanı yazar", () => {
    seed([...run(0, 10, 4), ...run(2, 10, 4), ...run(3, 4, 3), kindFrom(0, 1), kindFrom(1, 9), kindFrom(2, 2), kindFrom(3, 12)]);
    for (const n of ["46", "15"]) expect(rack().getAllByText(n).length).toBeGreaterThan(0);
  });

  it("elin anlık değeri hep görünür; bilgi yazıları kapalıyken boş masa açıklaması çıkmaz", () => {
    seed([...run(0, 10, 4), ...run(2, 10, 4), ...run(3, 4, 3), kindFrom(0, 1), kindFrom(1, 9), kindFrom(2, 2), kindFrom(3, 12)], {}, DEFAULT_TRAINING);
    expect(screen.getByTestId("counter")).toHaveTextContent("107 / 101");
    expect(screen.queryByText(/Henüz açan yok/)).toBeNull();
    expect(button(`${tables.openShort} 107 / 101`)).toBeInTheDocument();
  });

  const strong = () => [...run(0, 10, 4), ...run(2, 10, 4), ...run(3, 4, 3), kindFrom(0, 1), kindFrom(1, 9), kindFrom(2, 2), kindFrom(3, 12)];
  const passive = (count: string) => button(`${tables.openShort} ${count}`);

  it("sayı yetmiyorsa Aç soluktur; dokununca kaç puan eksik olduğunu söyler, el açılmaz", () => {
    const made = seed([...run(0, 10, 4), kindFrom(0, 1), kindFrom(1, 9), kindFrom(2, 2), kindFrom(3, 12)]);
    expect(passive("46 / 101")).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(passive("46 / 101"));
    expect(screen.getByText(format(tables.needPoints, { n: 55 }))).toBeInTheDocument();
    expect(made.tables.getState().view).toMatchObject({ opened: [null, null, null, null] });
  });

  it("katlamalıda sınır yükselince Aç o sayıya göre çalışır", () => {
    seed(strong(), { need: { points: 124, pairs: 5 }, opened: [null, "melds", null, null] });
    fireEvent.click(passive("107 / 124"));
    expect(screen.getByText(format(tables.needPoints, { n: 17 }))).toBeInTheDocument();
  });

  it("çifte giderken Aç çift sayısını gösterir ve yetince çiftleri açar", () => {
    const pair = (color: number, n: number) => [kindFrom(color, n), kindFrom(color, n) + KINDS];
    const four = [...pair(0, 1), ...pair(1, 3), ...pair(2, 9), ...pair(3, 11)];
    const made = seed([...four, ...pair(0, 13), kindFrom(2, 5)]);
    fireEvent.click(button(strings.okey.arrangePairs));
    expect(screen.getByTestId("counter")).toHaveTextContent("5 / 5 çift");
    fireEvent.click(button(`${tables.openShort} 5 / 5 çift`));
    expect(made.tables.getState().view).toMatchObject({ opened: ["pairs", null, null, null] });
  });

  it("Seri diz hep puanı, Çift diz hep çifti sayar; masaya dönünce de öyle kalır", () => {
    const pair = (color: number, n: number) => [kindFrom(color, n), kindFrom(color, n) + KINDS];
    // Bir seri (38) ve dört çift: çift sayısı çok olsa da Seri diz'de puan ve serinin altında değeri görünür.
    const made = seed([...run(3, 8, 4), ...pair(3, 2), ...pair(0, 9), ...pair(1, 10), ...pair(1, 13), kindFrom(2, 1), kindFrom(2, 6)]);
    const counter = () => screen.getByTestId("counter").textContent;
    expect(counter()).toBe("38 / 101");
    fireEvent.click(button(strings.okey.arrangePairs));
    expect(counter()).toBe("4 / 5 çift");
    expect(rack().queryByText("38")).toBeNull();
    fireEvent.click(button(strings.okey.arrangeMelds));
    expect(counter()).toBe("38 / 101");
    expect(rack().getByText("38")).toBeInTheDocument();
    fireEvent.click(button(strings.okey.arrangePairs));
    act(() => made.store.getState().goTo("menu"));
    act(() => made.store.getState().resumeTable("yuzBir"));
    expect(counter()).toBe("4 / 5 çift");
  });

  it("Çift diz az çiftte de çift sayısını gösterir, seriye dönmez", () => {
    seed([...run(3, 8, 4), kindFrom(0, 9), kindFrom(0, 9) + KINDS, kindFrom(2, 1), kindFrom(1, 3)]);
    fireEvent.click(button(strings.okey.arrangePairs));
    expect(screen.getByTestId("counter")).toHaveTextContent("1 / 5 çift");
  });

  it("çifte giderken okeyli çiftin yanına düşen taş çifti bozmaz", () => {
    const okey = kindFrom(1, 6);
    const [a, b, c] = [kindFrom(0, 3), kindFrom(2, 9), kindFrom(3, 12)];
    const { view, slots } = placed([[a, a + KINDS, c, b, okey], [b, okey + KINDS, c], []]);
    expect(layable(view, slots, 10, true).pairs).toEqual([[a, a + KINDS], [b, okey], [b, okey + KINDS]]);
    expect(layable(view, slots, 10).pairs).toEqual([[a, a + KINDS]]);
  });

  it("yeten el taş çekmeden açılmaz: Aç önce taş çektirir", () => {
    const made = seed(strong(), { step: "draw" });
    fireEvent.click(passive("107 / 101"));
    expect(screen.getByText(strings.okey.drawFirst)).toBeInTheDocument();
    expect(made.tables.getState().view).toMatchObject({ opened: [null, null, null, null] });
  });

  it("sıra bendeyken ıstaka sıra rengiyle çerçevelenir, rakipteyken çerçeve kalkar", () => {
    const made = seed([kindFrom(0, 1), kindFrom(1, 9), kindFrom(2, 2), kindFrom(3, 12)]);
    const frame = () => screen.getByRole("group", { name: strings.tiles.rack }).className;
    expect(frame()).toContain("handTurn");
    fireEvent.click(rack().getByRole("button", { name: "Sarı 1" }));
    expect(made.tables.getState().view).toMatchObject({ turn: 1 });
    expect(frame()).not.toContain("handTurn");
  });

  it("seçili taş parlayan pere işlenir; işleyen taşı atmak önce uyarır", () => {
    const seq = { id: 4, seat: 1, type: "run" as const, tiles: run(0, 5, 3), faces: run(0, 5, 3) };
    const made = seed([kindFrom(0, 8), kindFrom(0, 9), kindFrom(2, 2), kindFrom(3, 12)], { table: [seq], nextMeld: 5, opened: ["melds", "melds", null, null] });
    act(() => made.store.getState().updateSettings({ playStyle: "tap" }));
    fireEvent.click(rack().getByRole("button", { name: "Sarı 8" }));
    fireEvent.click(button(strings.okey.discard));
    expect(screen.getByText(tables.warnFits)).toBeInTheDocument();
    expect(rack().getAllByRole("button")).toHaveLength(4);
    expect(button(tables.discardAnyway)).toBeInTheDocument();
    fireEvent.click(button(/^Buraya işle/));
    expect(rack().getAllByRole("button")).toHaveLength(3);
    // Sıradaki taş "İşle" düğmesiyle.
    fireEvent.click(rack().getByRole("button", { name: "Sarı 9" }));
    fireEvent.click(button(tables.add));
    const view = made.tables.getState().view as unknown as YuzBirView;
    expect(view.table[0]!.tiles).toEqual(run(0, 5, 5));
    expect(view.fines).toEqual([0, 0, 0, 0]);
  });

  it("soldan alınan taş kullanılmadan atılamaz; Geri koy ile ortadan çekilir", () => {
    const left = kindFrom(0, 11);
    seed([kindFrom(0, 1), kindFrom(1, 9), kindFrom(2, 2), kindFrom(3, 12)], { step: "draw", discards: [[], [], [], [left]] });
    fireEvent.click(button(format(strings.okey.take, { tile: "Sarı 11" })));
    fireEvent.click(rack().getByRole("button", { name: "Sarı 1" }));
    fireEvent.click(button(strings.okey.discard));
    expect(screen.getAllByText(format(tables.useIt, { tile: "Sarı 11" })).length).toBeGreaterThan(0);
    expect(button(tables.leftEmpty)).toBeDisabled();
    fireEvent.click(button(tables.putBack));
    expect(button(strings.okey.drawButton)).toBeInTheDocument();
    // Geri konan taş yerinde durur, bu turda yeniden alınamaz.
    expect(button(`Sarı 11 ${tables.left}`)).toBeDisabled();
    expect(screen.getByText(tables.drawPile)).toBeInTheDocument();
    expect(rack().getAllByRole("button")).toHaveLength(4);
  });

  const opened = () => ({ table: [{ id: 4, seat: 1, type: "run" as const, tiles: run(0, 5, 3), faces: run(0, 5, 3) }], nextMeld: 5, opened: ["melds", "melds", null, null] as YuzBirState["opened"] });

  it("tek dokunuşta taş hemen atılır; işleyen taşta uyarı açıksa önce uyarır", () => {
    const made = seed([kindFrom(0, 8), kindFrom(2, 2), kindFrom(3, 12)], opened());
    fireEvent.click(rack().getByRole("button", { name: "Sarı 8" }));
    expect(screen.getByText(tables.warnFits)).toBeInTheDocument();
    expect(rack().getAllByRole("button")).toHaveLength(3);
    fireEvent.click(rack().getByRole("button", { name: "Kırmızı 12" }));
    expect(made.tables.getState().view).toMatchObject({ turn: 1 });
    expect(rack().getAllByRole("button")).toHaveLength(2);
  });

  it("yerdeki okeyi aldıran taş atılırken açmamış oyuncu da uyarılır; yine de atınca 100 ceza", () => {
    const okey = kindFrom(1, 6);
    const table = [{ id: 4, seat: 1, type: "run" as const, tiles: [kindFrom(0, 5), okey, kindFrom(0, 7)], faces: run(0, 5, 3) }];
    const made = seed([kindFrom(0, 6), kindFrom(2, 2), kindFrom(3, 12)], { table, nextMeld: 5, okeyBy: { [okey]: 1 }, opened: [null, "melds", null, null] });
    fireEvent.click(rack().getByRole("button", { name: "Sarı 6" }));
    expect(screen.getByText(tables.warnSwap)).toBeInTheDocument();
    expect(screen.getByText(tables.warnSwapStatus)).toBeInTheDocument();
    expect(rack().getAllByRole("button")).toHaveLength(3);
    fireEvent.click(button(tables.discardAnyway));
    expect(made.tables.getState().view).toMatchObject({ turn: 1, fines: [100, 0, 0, 0] });
    expect(screen.getByText(strings.tables.events.penaltySwapMe)).toBeInTheDocument();
  });

  it("işler taş uyarısı kapalıyken işleyen taş da tek dokunuşta atılır", () => {
    localStorage.setItem("king.settings", JSON.stringify({ yuzBirWarn: false }));
    const made = seed([kindFrom(0, 8), kindFrom(2, 2), kindFrom(3, 12)], opened());
    fireEvent.click(rack().getByRole("button", { name: "Sarı 8" }));
    expect(screen.queryByText(tables.warnFits)).toBeNull();
    expect(made.tables.getState().view).toMatchObject({ turn: 1 });
  });

  it("Hepsini işle işleyen taşları sırayla pere ekler, son taşı elde bırakır", async () => {
    const made = seed([kindFrom(0, 8), kindFrom(0, 9), kindFrom(2, 2), kindFrom(3, 12)], opened());
    fireEvent.click(button(tables.addAll));
    for (let i = 0; i < 20; i++) await act(() => vi.advanceTimersByTimeAsync(300));
    const view = made.tables.getState().view as unknown as YuzBirView;
    expect(view.table[0]!.tiles).toEqual(run(0, 5, 5));
    expect(rack().getAllByRole("button")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: tables.addAll })).toBeNull();
  });

  it("işlenen taş Geri al ile ıstakadaki yerine döner; taş atılınca düğme kalkar", () => {
    const made = seed([kindFrom(0, 8), kindFrom(2, 2), kindFrom(3, 12)], opened());
    const names = () => rack().getAllByRole("button").map((b) => b.getAttribute("aria-label") ?? b.textContent);
    const before = names();
    expect(screen.queryByRole("button", { name: tables.undo })).toBeNull();
    fireEvent.click(rack().getByRole("button", { name: "Sarı 8" }));
    fireEvent.click(button(tables.add));
    expect(names()).toHaveLength(2);
    fireEvent.click(button(tables.undo));
    expect(names()).toEqual(before);
    expect((made.tables.getState().view as unknown as YuzBirView).table[0]!.tiles).toEqual(run(0, 5, 3));
    fireEvent.click(rack().getByRole("button", { name: "Sarı 8" }));
    fireEvent.click(button(tables.add));
    fireEvent.click(rack().getByRole("button", { name: "Kırmızı 12" }));
    expect(screen.queryByRole("button", { name: tables.undo })).toBeNull();
  });

  it("okey birden çok pere uyuyorsa İşle rastgele birini seçmez; oyuncu pere dokunur", () => {
    const two = { ...opened(), nextMeld: 6, table: [...opened().table, { id: 5, seat: 1, type: "run" as const, tiles: run(2, 8, 3), faces: run(2, 8, 3) }] };
    const made = seed([kindFrom(1, 6), kindFrom(2, 2), kindFrom(3, 12)], two);
    act(() => made.store.getState().updateSettings({ playStyle: "tap" }));
    // İlk dokunuş ters duran okeyi açar, ikincisi seçer.
    for (let i = 0; i < 2; i++) fireEvent.click(rack().getByRole("button", { name: "Okey: Mavi 6" }));
    expect(screen.getByText(tables.pickMeld)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: tables.add })).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Buraya işle/ })).toHaveLength(2);
  });

  it("elde tek taş kalınca At yerine Eli bitir yazar; taş seçmeden dokununca el biter", () => {
    const made = seed([kindFrom(2, 2)], opened());
    expect(screen.getByText(tables.lastTile)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: strings.okey.discard })).toBeNull();
    fireEvent.click(button(strings.okey.finishHand));
    expect(made.tables.getState().view).toMatchObject({ phase: "roundOver", result: { winner: 0 } });
  });

  it("elde yerdeki okeyi alan taş varsa Okeyi al seçim yapmadan da görünür ve okeyi alır", () => {
    // Okey mavi 6; yerde Sarı 5 · okey (Sarı 6) · Sarı 7. Elde Sarı 6 var.
    const okeyTile = kindFrom(1, 6);
    const seq = { id: 4, seat: 1, type: "run" as const, tiles: [kindFrom(0, 5), okeyTile, kindFrom(0, 7)], faces: run(0, 5, 3) };
    const made = seed([kindFrom(0, 6), kindFrom(2, 2), kindFrom(3, 12)], { table: [seq], nextMeld: 5, opened: ["melds", "melds", null, null] });
    fireEvent.click(button(tables.swap));
    const view = made.tables.getState().view as unknown as YuzBirView;
    expect(view.table[0]!.tiles).toEqual(run(0, 5, 3));
    expect(view.hand).toContain(okeyTile);
  });

  it("yerde çift varken Hepsini işle elindeki çiftleri de indirir", async () => {
    const pairMeld = { id: 5, seat: 2, type: "pair" as const, tiles: [kindFrom(3, 4), kindFrom(3, 4) + KINDS], faces: [kindFrom(3, 4), kindFrom(3, 4)] };
    const base = opened();
    const made = seed([kindFrom(0, 8), kindFrom(2, 2), kindFrom(2, 2) + KINDS, kindFrom(3, 12)], { ...base, table: [...base.table, pairMeld], nextMeld: 6, opened: ["melds", "melds", "pairs", null] });
    fireEvent.click(button(tables.addAll));
    for (let i = 0; i < 20; i++) await act(() => vi.advanceTimersByTimeAsync(300));
    const view = made.tables.getState().view as unknown as YuzBirView;
    expect(view.table.at(-1)!.tiles).toEqual([kindFrom(2, 2), kindFrom(2, 2) + KINDS]);
    expect(view.table[0]!.tiles).toEqual(run(0, 5, 4));
    expect(view.hand).toEqual([kindFrom(3, 12)]);
  });
});

describe("eli başlatanın çay bardağı", () => {
  type AnyState = { dealer: number; turn: number };
  const cards: readonly { id: "batak" | "ucluBatak" | "ucBesSekiz" | "pisti" | "pisYedili" | "papazKimde"; players: number; change?: object; seat: (s: AnyState) => number }[] = [
    { id: "batak", players: 4, seat: (s) => (s.dealer + 1) % 4 },
    { id: "batak", players: 4, change: { step: "play", declarer: 2, contract: 6, trump: "H", turn: 2, bids: [0, 0, 6, 0] }, seat: () => 2 },
    { id: "ucluBatak", players: 3, seat: (s) => (s.dealer + 1) % 3 },
    { id: "ucBesSekiz", players: 3, seat: (s) => s.dealer },
    { id: "pisti", players: 4, seat: (s) => (s.dealer + 1) % 4 },
    { id: "pisYedili", players: 4, seat: (s) => (s.dealer + 1) % 4 },
    { id: "papazKimde", players: 4, seat: (s) => s.turn },
  ];
  it.each(cards)("$id $change", ({ id, players, change, seat }) => {
    const game = GAME_MODULES[id];
    const start = game.create(Object.fromEntries(game.fields.map((f) => [f.key, f.fallback])) as never, players, 3) as unknown as AnyState;
    const state = { ...start, ...change };
    localStorage.setItem(`king.games.${id}.table`, JSON.stringify({ game: id, state, players, level: "easy", savedAt: Date.now() }));
    const { store } = setup();
    act(() => store.getState().resumeTable(id));
    const mark = screen.getByRole("img", { name: strings.table.starter });
    expect(mark.closest("[data-seat]")).toHaveAttribute("data-seat", String(seat(start)));
  });

  it("tahta oyununda çıkmaz", () => {
    const { store } = setup();
    act(() => store.getState().openGame("tavla"));
    fireEvent.click(button(/^Oyna/));
    expect(screen.queryByRole("img", { name: strings.table.starter })).toBeNull();
  });
});

describe("Papaz Kimde masası", () => {
  it("atılan çift ortada açık kalır: çekilen kart ve eşi; sonraki çekiş silmez", async () => {
    const game = GAME_MODULES.papazKimde;
    const base = game.create({ rounds: 1 }, 3, 1) as PapazState;
    const state: PapazState = { ...base, turn: 0, hands: [["H5", "C7", "S8"], ["S13", "H2", "D4"], ["S5", "D9", "C3"]], out: [], lastDraw: null, lastCard: null };
    localStorage.setItem("king.games.papazKimde.table", JSON.stringify({ game: "papazKimde", state, players: 3, level: "easy", savedAt: Date.now() }));
    const { tables, store } = setup();
    act(() => store.getState().resumeTable("papazKimde"));
    const label = format(strings.papaz.pairLabel, { card: cardName("S5"), mate: cardName("H5") });
    expect(screen.queryByRole("img", { name: label })).toBeNull();
    fireEvent.click(button(format(strings.papaz.pick, { n: 1 })));
    expect(screen.getByRole("img", { name: label })).toBeInTheDocument();
    // Rakip (eşleşmeyen) bir kart çeker: çift ortada kalır.
    for (let i = 0; i < 40 && tables.getState().view!.turn !== 0; i++) await act(() => vi.advanceTimersByTimeAsync(10));
    expect((tables.getState().view as unknown as { lastDraw: { pair: number | null } }).lastDraw.pair).toBeNull();
    expect(screen.getByRole("img", { name: label })).toBeInTheDocument();
  });
});

describe("Okey masası", () => {
  const open = () => {
    const made = setup();
    act(() => made.store.getState().resumeTable("okey"));
    return made;
  };
  const rack = () => within(screen.getByRole("group", { name: strings.tiles.rack }));

  it("taş seçilir, At ile atılır; sıra rakibe geçer, rakipler oynar, sonra taş çekilir", async () => {
    readyToFinish(undefined, false);
    const { tables, store } = open();
    act(() => store.getState().updateSettings({ playStyle: "tap" }));
    const discard = () => button(strings.okey.discard);
    // Atma sırası bende: taş seçilmeden de düğme renkli (etkin); dokununca taş seçmesi söylenir, hamle olmaz.
    expect(discard()).toBeEnabled();
    fireEvent.click(discard());
    expect(tables.getState().view).toMatchObject({ turn: 0 });
    fireEvent.click(rack().getByRole("button", { name: "Sarı 1" }));
    expect(rack().getByRole("button", { name: "Sarı 1" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(discard());
    expect(tables.getState().view).toMatchObject({ turn: 1 });
    expect(rack().queryByRole("button", { name: "Sarı 1" })).toBeNull();
    for (let i = 0; i < 40 && tables.getState().view!.turn !== 0; i++) await act(() => vi.advanceTimersByTimeAsync(10));
    expect(screen.getByText(strings.okey.draw)).toBeInTheDocument();
    fireEvent.click(button(strings.okey.drawButton));
    expect(rack().getAllByRole("button")).toHaveLength(15);
    expect(rack().getAllByRole("button", { name: /yeni çektin/ })).toHaveLength(1);
  });

  it("el bitiyorken At ile Bitir yan yana; dokunuş yalnız seçer, At bitirmeden atar (okeye dönmek için)", () => {
    readyToFinish();
    const { tables } = open();
    expect(button(strings.okey.discard)).toBeEnabled();
    expect(button(strings.okey.finish)).toBeEnabled();
    // Tek dokunuş ayarında bile bitiren taş ne atılır ne eli bitirir.
    fireEvent.click(rack().getByRole("button", { name: "Kırmızı 13" }));
    expect(tables.getState().view).toMatchObject({ turn: 0, phase: "play" });
    expect(rack().getByRole("button", { name: "Kırmızı 13" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(button(strings.okey.discard));
    expect(tables.getState().view).toMatchObject({ turn: 1, phase: "play" });
    expect(screen.queryByRole("button", { name: strings.okey.finish })).toBeNull();
  });

  it("başka taş seçiliyken de Bitir bitiren taşla bitirir", () => {
    readyToFinish();
    const { tables } = open();
    fireEvent.click(rack().getByRole("button", { name: "Sarı 1" }));
    fireEvent.click(button(strings.okey.finish));
    expect(tables.getState().view).toMatchObject({ phase: "roundOver", result: { winner: 0 } });
  });

  it("el bitiyorsa Bitir çıkar; özet kimin bittiğini ve puanları yazar; sonraki el başlar", async () => {
    readyToFinish();
    const { tables } = open();
    fireEvent.click(button(strings.okey.finish));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText(format(strings.tables.notes.okey_finishedMe, { n: 2 }))).toBeInTheDocument();
    expect(dialog.getAllByText("−2")).toHaveLength(3);
    expect(dialog.getByRole("img", { name: "Kırmızı 13" })).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: strings.summary.nextHand }));
    expect(tables.getState().view).toMatchObject({ round: 1, phase: "play" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("oyun bitince kazanan yazar, Tekrar oyna hemen başlar", async () => {
    readyToFinish([5, 2, 9, 9]);
    const { tables } = open();
    fireEvent.click(button(strings.okey.finish));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(tables.getState().saved).toEqual({});
    // En çok puanı kalan kazanır: 9 − 2 = 7 ile iki rakip berabere.
    expect(screen.getByRole("heading", { name: format(strings.tables.winners, { names: "Mert, Zeynep" }) })).toBeInTheDocument();
    fireEvent.click(button(strings.gameOver.playAgain));
    expect(tables.getState().view).toMatchObject({ round: 0, phase: "play", scores: [20, 20, 20, 20] });
  });

  it("tek dokunuşta (ön ayar) sıra bendeyken dokunulan taş hemen atılır", () => {
    readyToFinish(undefined, false);
    const { tables } = open();
    fireEvent.click(rack().getByRole("button", { name: "Sarı 1" }));
    expect(tables.getState().view).toMatchObject({ turn: 1 });
    expect(rack().queryByRole("button", { name: "Sarı 1" })).toBeNull();
  });

  it("taş ok tuşuyla ve boş yuvaya dokunarak taşınır; Seri diz yeniden dizer", () => {
    readyToFinish();
    const { store } = open();
    act(() => store.getState().updateSettings({ playStyle: "drag" }));
    const slotOf = (name: string) => Number(rack().getByRole("button", { name }).closest("[data-slot]")!.getAttribute("data-slot"));
    const from = slotOf("Kırmızı 13");
    fireEvent.keyDown(rack().getByRole("button", { name: "Kırmızı 13" }), { key: "ArrowLeft" });
    expect(slotOf("Kırmızı 13")).toBe(from - 1);
    const empty = [...document.querySelectorAll("[data-slot]")].find((el) => el.childElementCount === 0)!;
    fireEvent.click(rack().getByRole("button", { name: "Kırmızı 13" }));
    fireEvent.click(empty);
    expect(slotOf("Kırmızı 13")).toBe(Number(empty.getAttribute("data-slot")));
    fireEvent.click(button(strings.okey.arrangeMelds));
    expect(slotOf("Kırmızı 13")).toBe(from);
  });
});

describe("kurallar sayfası masa ayarına uyar", () => {
  it("sayılar ayardan gelir, kapalı ayarın satırı çıkmaz", () => {
    const lines = strings.gameRules.pisYedili.flatMap((section) => section.lines);
    const on = ruleLines(lines, { handSize: 7, sevenDraw: 2, stackSevens: true, eightSkips: false, target: 51 });
    expect(on).toContain("7: sıradaki 2 kart çeker.");
    expect(on.some((l) => l.includes("51 cezaya"))).toBe(true);
    expect(on.some((l) => l.startsWith("8:"))).toBe(false);
    expect(on.some((l) => l.includes("{") || l.startsWith("?"))).toBe(false);
    const uclu = (open: boolean) => ruleLines(strings.gameRules.ucluBatak.flatMap((section) => section.lines), { rounds: 6, minBid: 7, open });
    expect(uclu(false).some((l) => l.includes("görmeden"))).toBe(true);
    expect(uclu(true).some((l) => l.includes("görmeden"))).toBe(false);
    expect(uclu(true).some((l) => l.includes("önce eline alır"))).toBe(true);
    const batak = ruleLines(
      strings.gameRules.batak.flatMap((section) => section.lines),
      { mode: "partners", minBid: 8, rounds: 13, mustBeat: false, trumpBreak: true, zeroPenalty: true },
    );
    expect(batak).toContain("Herkes geçerse ihale ilk konuşana 7 ile kalır.");
    expect(batak).toContain("13 el sonunda en çok puanı olan kazanır.");
    expect(batak.some((l) => l.includes("geçmek zorundasın"))).toBe(false);
    expect(batak.some((l) => l.includes("eşi elini yere açar"))).toBe(true);
  });
});

describe("Kelime Dizmece ipucu: yazılacak kelime yokken", () => {
  /** İlk hamle bende, boş tahta, yalnız ünsüz: hiçbir kelime yazılamaz. */
  function stuck(bag: number) {
    const game = GAME_MODULES.kelimeDizme;
    const state = game.create({ length: "full" } as never, 2, 1);
    const rack = [..."ğjjvvfç"].map((ch) => ALPHABET.indexOf(ch));
    const next = { ...state, turn: 0, racks: [rack, state.racks[1]!], bag: state.bag.slice(0, bag) };
    localStorage.setItem("king.games.kelimeDizme.table", JSON.stringify({ game: "kelimeDizme", state: next, players: 2, level: "hard", savedAt: Date.now() }));
    const { store, tables } = setup();
    act(() => store.getState().resumeTable("kelimeDizme"));
    return tables;
  }

  it("harf değiştirilebiliyorsa paneli önerilen harfler seçili açar", () => {
    const tables = stuck(40);
    fireEvent.click(button(strings.tables.hint));
    expect(screen.getByText(strings.kelimeDizme.hintSwap)).toBeInTheDocument();
    const dialog = within(screen.getByRole("dialog"));
    const picked = dialog.getAllByRole("button", { pressed: true }).length;
    expect(picked).toBeGreaterThan(0);
    fireEvent.click(dialog.getByRole("button", { name: format(strings.kelimeDizme.swapGo, { n: picked }) }));
    expect(tables.getState().view?.turn).toBe(1);
  });

  it("torbada harf azsa pas geçilebileceğini söyler", () => {
    stuck(3);
    fireEvent.click(button(strings.tables.hint));
    expect(screen.getByText(strings.kelimeDizme.hintPass)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
