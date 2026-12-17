import { GAME_MODULES, MODULE_IDS, kindFrom, type OkeyState } from "@king/games";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../App";
import { memorySlot } from "../../game/saveSlot";
import { createGameStore } from "../../game/store";
import { GameStoreProvider } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { createTablesStore, moduleOf, type TablesStore } from "../../tables/store";
import { TablesStoreProvider } from "../../tables/useTables";
import { fieldText } from "./GameSettings";

const t = strings.gameMenu;
const button = (name: string | RegExp) => screen.getByRole("button", { name });

function setup(prepare?: (tables: TablesStore) => void) {
  const store = createGameStore({ coach: () => null, slot: memorySlot(), seed: () => 5 });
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

/** Eli bitmeye hazır bir Okey masası: 14 taşlık perler + atılacak bir taş, sıra oyuncuda. */
function readyToFinish(scores = [20, 20, 20, 20]) {
  const run = (color: number, from: number, n: number) => Array.from({ length: n }, (_, i) => kindFrom(color, from + i));
  const hand = [...run(0, 1, 5), ...run(1, 3, 5), ...run(2, 6, 4), kindFrom(3, 13)];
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
  localStorage.setItem("king.games.okey.table", JSON.stringify({ game: "okey", state: next, players: 4, level: "easy", savedAt: 1 }));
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
    fireEvent.click(screen.getByRole("radio", { name: strings.difficulty.hard }));
    expect(tables.getState().options[game].level).toBe("hard");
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

describe("Okey masası", () => {
  const open = () => {
    const made = setup();
    act(() => made.store.getState().resumeTable("okey"));
    return made;
  };
  const rack = () => within(screen.getByRole("group", { name: strings.tiles.rack }));

  it("taş seçilir, At ile atılır; sıra rakibe geçer, rakipler oynar, sonra taş çekilir", async () => {
    readyToFinish();
    const { tables } = open();
    const discard = () => button(strings.okey.discard);
    expect(discard()).toBeDisabled();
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

  it("el bitiyorsa Bitir çıkar; özet kimin bittiğini ve puanları yazar; sonraki el başlar", async () => {
    readyToFinish();
    const { tables } = open();
    fireEvent.click(button(strings.okey.finish));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText(format(strings.tables.notes.okey_finished, { name: "Sen", n: 2 }))).toBeInTheDocument();
    expect(dialog.getAllByText("−2")).toHaveLength(3);
    expect(dialog.getByRole("img", { name: "Kırmızı 13" })).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: strings.summary.nextHand }));
    expect(tables.getState().view).toMatchObject({ round: 1, phase: "play" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("oyun bitince kazanan yazar, Yeni oyun hemen başlar", async () => {
    readyToFinish([5, 2, 9, 9]);
    const { tables } = open();
    fireEvent.click(button(strings.okey.finish));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(tables.getState().saved).toEqual({});
    // En çok puanı kalan kazanır: 9 − 2 = 7 ile iki rakip berabere.
    expect(screen.getByRole("heading", { name: format(strings.tables.winners, { names: "Mert, Zeynep" }) })).toBeInTheDocument();
    fireEvent.click(button(strings.gameOver.newGame));
    expect(tables.getState().view).toMatchObject({ round: 0, phase: "play", scores: [20, 20, 20, 20] });
  });

  it("taş ok tuşuyla ve boş yuvaya dokunarak taşınır; Seri diz yeniden dizer", () => {
    readyToFinish();
    open();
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
