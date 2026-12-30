import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../App";
import { memorySlot } from "../../game/saveSlot";
import { createGameStore } from "../../game/store";
import { GameStoreProvider } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { createProgressStore, type ProgressStore } from "../../progress/store";
import { ProgressStoreProvider } from "../../progress/useProgress";
import { createTablesStore, type ModuleResult, type TablesStore } from "../../tables/store";
import { TablesStoreProvider } from "../../tables/useTables";

const t = strings.progress;
const NOON = new Date(2026, 11, 1, 12).getTime();
const win = (i: number, over: Partial<ModuleResult> = {}): ModuleResult => ({ game: "okey", endedAt: NOON + i, level: "hard", players: 4, won: true, ...over });

function setup(results: readonly ModuleResult[] = []) {
  localStorage.setItem("king.games.results", JSON.stringify(results));
  const store = createGameStore({ coach: () => null, slot: memorySlot(), seed: () => 5 });
  const tables: TablesStore = createTablesStore({ timing: () => ({ botMin: 5, botMax: 5, trickHold: 10 }), random: () => 0.3 });
  const progress: ProgressStore = createProgressStore();
  render(
    <GameStoreProvider store={store}>
      <TablesStoreProvider store={tables}>
        <ProgressStoreProvider store={progress}>
          <App />
        </ProgressStoreProvider>
      </TablesStoreProvider>
    </GameStoreProvider>,
  );
  return { store, tables, progress };
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("kademeler ve rozetler", () => {
  it("eski sonuçlar sessizce sayılır; ana ekrandaki düğme paneli açar", () => {
    const { progress } = setup([win(1), win(2), win(3), win(4), win(5)]);
    expect(screen.queryByTestId("progress-toast")).toBeNull();
    expect(progress.getState().progress.games.okey?.w).toEqual([0, 0, 5]);
    fireEvent.click(screen.getByRole("button", { name: t.button }));
    expect(screen.getByRole("heading", { name: t.title })).toBeInTheDocument();
    expect(screen.getByTestId("badge-ilkCay")).toHaveAttribute("data-earned");
    expect(screen.getByTestId("badge-pir")).not.toHaveAttribute("data-earned");
    expect(screen.getByText(format(t.badgesCount, { n: 3, total: 19 }))).toBeInTheDocument();
  });

  it("oyun sayfasında kademe ve sonraki kademe yazar", () => {
    const { store } = setup([win(1), win(2), win(3), win(4), win(5)]);
    act(() => store.getState().openGame("okey"));
    const row = screen.getByTestId("rank-row");
    expect(row).toHaveAttribute("data-rank", "gedikli");
    expect(row).toHaveTextContent(format(t.nextMasaKurdu, { have: 5, need: 15 }));
    act(() => store.getState().openGame("batak"));
    expect(screen.getByTestId("rank-row")).toHaveTextContent(format(t.nextGedikli, { have: 0, need: 5 }));
  });

  it("yeni maç bitince kısa bildirim çıkar ve kendiliğinden kaybolur", () => {
    const { tables } = setup();
    act(() => tables.getState().start("okey"));
    act(() => tables.getState().abandon());
    // Hamle yapılmadan bırakılan masa sayılmaz; doğrudan sonuç ekleyelim.
    act(() => tables.setState({ results: [win(10)] }));
    expect(screen.getByTestId("progress-toast")).toHaveTextContent(format(t.toastBadge, { name: t.badges.ilkCay.name }));
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.queryByTestId("progress-toast")).toBeNull();
  });
});

describe("karakterler", () => {
  it("masada rakipler karakter adlarıyla oturur; plakaya dokununca karakter kartı açılır", () => {
    const { store, tables } = setup([win(1, { cast: ["sabri", "gul", "hasmet"] }), win(2, { won: false, cast: ["sabri"], beatBy: ["sabri"] })]);
    act(() => store.getState().openGame("okey"));
    act(() => {
      tables.getState().start("okey");
      store.getState().openScreen("play");
    });
    const cast = tables.getState().table!.cast!;
    expect(cast).toHaveLength(3);
    const first = strings.characters[cast[0]!];
    const plate = screen.getByTitle(format(strings.character.open, { nick: first.nick }));
    expect(plate).toHaveAttribute("role", "button");
    expect(plate).toHaveTextContent(first.name);
    fireEvent.click(plate);
    const sheet = screen.getByRole("heading", { name: first.nick }).closest("[role=dialog]") ?? document.body;
    expect(within(sheet as HTMLElement).getByText(first.about)).toBeInTheDocument();
    expect(screen.getByTestId("character-record")).toBeInTheDocument();
    if (cast[0] === "sabri") expect(screen.getByTestId("character-record")).toHaveTextContent(format(strings.character.record, { n: 2, won: 1, lost: 1 }));
  });
});
