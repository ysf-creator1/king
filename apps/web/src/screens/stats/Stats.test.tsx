import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../../App";
import { memorySlot } from "../../game/saveSlot";
import type { GameResult, StatsData } from "../../game/stats";
import { createGameStore, type GameStore } from "../../game/store";
import { GameStoreProvider } from "../../game/useGame";
import { format, strings } from "../../i18n";

const t = strings.stats;

function game(id: string, patch: Partial<GameResult> = {}): GameResult {
  return { id, endedAt: Date.UTC(2026, 11, 15, 12), levels: ["easy", "hard", "easy"], selectionMode: "secmeli", coached: false, score: 0, place: 2, won: false, kingBy: null, hands: [], ...patch };
}

function setup(stats?: StatsData): GameStore {
  const store = createGameStore({ coach: () => null, slot: memorySlot(), seed: () => 5, stats });
  render(
    <GameStoreProvider store={store}>
      <App />
    </GameStoreProvider>,
  );
  return store;
}

beforeEach(() => localStorage.clear());

describe("İstatistik", () => {
  it("ana menüden açılır; oyun yoksa boş durum ve Oyna düğmesi", () => {
    const store = setup();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(strings.menu.stats) }));
    expect(store.getState().screen).toBe("stats");
    expect(screen.getByRole("heading", { name: t.title })).toBeInTheDocument();
    expect(screen.getByText(t.empty)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: t.play }));
    expect(store.getState().screen).toBe("newGame");
  });

  it("Başarımlar şimdilik kapalı ve 'yakında' yazar", () => {
    setup();
    const button = screen.getByRole("button", { name: new RegExp(`${strings.menu.achievements}.*${strings.app.comingSoon}`) });
    expect(button).toBeDisabled();
  });

  it("özet, sıralar, seviyeler, kontratlar ve son oyunlar görünür", () => {
    const store = setup({
      version: 1,
      games: [
        game("a", { won: true, place: 1, score: 320, coached: true, hands: [{ contract: "kupa", mine: true, score: -30 }] }),
        game("b", { place: 3, score: -120, hands: [{ contract: "koz", mine: false, score: 150 }] }),
      ],
    });
    act(() => store.getState().openScreen("stats"));
    expect(screen.getByText(format(t.winRate, { n: 50 }))).toBeInTheDocument();
    expect(screen.getByText("+100")).toBeInTheDocument(); // ortalama puan
    expect(screen.getAllByText("+320")).toHaveLength(2); // en iyi puan ve son oyunlar
    expect(screen.getByLabelText(format(t.placeCount, { n: 1, count: 1 }))).toBeInTheDocument();
    expect(screen.getByLabelText(format(t.placeCount, { n: 3, count: 1 }))).toBeInTheDocument();
    expect(screen.getByText(strings.difficulty.hard)).toBeInTheDocument();
    expect(screen.getByText(format(t.levelRow, { won: 1, played: 2 }))).toBeInTheDocument();
    expect(screen.getByText(strings.contracts.kupa)).toBeInTheDocument();
    expect(screen.getByText(format(t.chosenRow, { n: 1, average: "−30" }))).toBeInTheDocument();
    expect(screen.getByText(format(t.contractRow, { played: 1, average: "+150" }))).toBeInTheDocument();
    expect(screen.getByText(t.coached)).toBeInTheDocument();
  });

  it("sıfırlama onay ister; vazgeçince kalır, onaylanınca silinir", () => {
    const store = setup({ version: 1, games: [game("a")] });
    act(() => store.getState().openScreen("stats"));
    fireEvent.click(screen.getByRole("button", { name: t.reset }));
    expect(screen.getByText(format(t.resetHint, { n: 1 }))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: t.cancel }));
    expect(store.getState().stats.games).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: t.reset }));
    fireEvent.click(screen.getByRole("button", { name: t.resetConfirm }));
    expect(store.getState().stats.games).toHaveLength(0);
    expect(screen.getByText(t.empty)).toBeInTheDocument();
  });
});
