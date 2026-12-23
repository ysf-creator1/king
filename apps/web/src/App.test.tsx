import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "./App";
import { memorySlot } from "./game/saveSlot";
import { createGameStore, type GameStore } from "./game/store";
import { GameStoreProvider } from "./game/useGame";
import { GAMES } from "./games/catalog";
import { strings } from "./i18n";
import { openKingPage } from "./test/menu";

const t = strings.gameMenu;

function setup(slot = memorySlot()): GameStore {
  const store = createGameStore({ coach: () => null, slot, seed: () => 5, settings: { speed: "normal" } });
  render(
    <GameStoreProvider store={store}>
      <App />
    </GameStoreProvider>,
  );
  return store;
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const back = () => fireEvent.click(button(strings.app.back));

beforeEach(() => localStorage.clear());

describe("ana ekran", () => {
  it("uygulama adı, üç bölüm ve ayarlar görünür; bölümlerin hepsinde oynanabilir oyun var", () => {
    setup();
    expect(screen.getByRole("heading", { name: strings.app.name })).toBeInTheDocument();
    expect(button(strings.sections.cards)).toBeInTheDocument();
    expect(button(strings.sections.tiles)).toBeInTheDocument();
    for (const section of ["board", "words"] as const) {
      expect(button(strings.sections[section])).not.toHaveAccessibleName(new RegExp(strings.app.comingSoon));
    }
    expect(button(strings.app.settings)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: new RegExp(strings.menu.continueTitle) })).toBeNull();
  });

  it("bölümde hazır oyun düğmedir, hazırlananlar yalnız listede görünür", () => {
    setup();
    fireEvent.click(button(strings.sections.cards));
    for (const game of GAMES.filter((g) => g.section === "cards")) {
      const { name } = strings.games[game.id];
      expect(screen.getByText(name)).toBeInTheDocument();
      expect(screen.queryAllByRole("button", { name: new RegExp(`^${name}`) })).toHaveLength(game.ready ? 1 : 0);
    }
    back();
    expect(screen.getByRole("heading", { name: strings.app.name })).toBeInTheDocument();
  });

  it("King'e üç dokunuşta başlanır: bölüm, oyun, Oyna", () => {
    const store = setup();
    openKingPage();
    expect(button(new RegExp(`^${t.play}`))).toHaveTextContent(strings.difficulty.hard);
    fireEvent.click(button(new RegExp(`^${t.play}`)));
    expect(store.getState().screen).toBe("table");
    expect(store.getState().session!.seats.map((s) => s.difficulty)).toEqual([null, "hard", "hard", "hard"]);
  });

  it("yarım oyun: ana ekranda ve oyun sayfasında Devam et; Yeni oyun önce uyarır", () => {
    const store = setup();
    act(() => store.getState().startGame({ selectionMode: "naturel", levels: ["hard", "easy", "easy"] }));
    const id = store.getState().session!.id;
    act(() => store.getState().leaveTable());
    expect(button(new RegExp(strings.menu.continueTitle))).toHaveTextContent(/King · El 1\/20/);

    openKingPage();
    expect(screen.queryByRole("button", { name: new RegExp(`^${t.play}`) })).toBeNull();
    fireEvent.click(button(t.newGame));
    expect(screen.getByText(strings.newGame.replaceWarning)).toBeInTheDocument();
    back();
    fireEvent.click(button(new RegExp(strings.menu.continueTitle)));
    expect(store.getState().session!.id).toBe(id);
  });

  it("King'in araçları kendi sayfasında; geri düğmesi aynı sayfaya döner", () => {
    const store = setup();
    openKingPage();
    const tools = [
      [t.rules, "lessons"],
      [t.tableSettings, "newGame"],
      [t.tutor, "training"],
      [t.puzzles, "puzzles"],
      [t.stats, "stats"],
      [t.online, "online"],
    ] as const;
    for (const [name, target] of tools) {
      fireEvent.click(button(name));
      expect(store.getState().screen).toBe(target);
      back();
      expect(store.getState().screen).toBe("game");
    }
    back();
    expect(store.getState().screen).toBe("section");
    back();
    expect(store.getState().screen).toBe("menu");
  });
});
