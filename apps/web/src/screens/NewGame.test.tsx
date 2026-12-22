import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { DEFAULT_LEVELS, loadLevels } from "../game/lastLevels";
import { memorySlot } from "../game/saveSlot";
import { createGameStore, type GameStore } from "../game/store";
import { GameStoreProvider } from "../game/useGame";
import { format, strings } from "../i18n";

const t = strings.newGame;

function setup(): GameStore {
  // Masa açıldığında botlar oynamasın diye zamanlama "normal" (zamanlayıcılar bu testte çalışmaz).
  const store = createGameStore({ coach: () => null, slot: memorySlot(), seed: () => 5, settings: { speed: "normal" } });
  render(
    <GameStoreProvider store={store}>
      <App />
    </GameStoreProvider>,
  );
  act(() => store.getState().goTo("newGame"));
  return store;
}

const levelGroup = () => screen.getByRole("radiogroup", { name: t.difficulty });
const opponentGroup = (i: number) =>
  screen.getByRole("radiogroup", { name: format(t.opponentLevel, { name: strings.players.seatNames[i]!, place: strings.players.places[i]! }) });

beforeEach(() => localStorage.clear());

describe("Yeni oyun: rakip seviyeleri", () => {
  it("bütün seviyeler seçilebilir (kilit yok)", () => {
    setup();
    for (const d of ["easy", "medium", "hard", "expert"] as const) {
      const radio = within(levelGroup()).getByRole("radio", { name: new RegExp(strings.difficulty[d]) });
      expect(radio).toBeEnabled();
    }
    expect(screen.queryByText(strings.app.comingSoon)).toBeNull();
  });

  it("tek seviye seçilince üç rakip de o seviyede başlar", () => {
    const store = setup();
    fireEvent.click(within(levelGroup()).getByRole("radio", { name: new RegExp(strings.difficulty.hard) }));
    fireEvent.click(screen.getByRole("button", { name: t.start }));
    expect(store.getState().session!.seats.map((s) => s.difficulty)).toEqual([null, "hard", "hard", "hard"]);
  });

  it("seçilen seviye sonraki açılışta hatırlanır; bozuk kayıt varsayılana döner", () => {
    const store = setup();
    fireEvent.click(within(levelGroup()).getByRole("radio", { name: new RegExp(strings.difficulty.hard) }));
    fireEvent.click(screen.getByRole("button", { name: t.start }));
    expect(store.getState().levels).toEqual(["hard", "hard", "hard"]);
    expect(loadLevels()).toEqual(["hard", "hard", "hard"]);
    localStorage.setItem("king.levels", '["hard","çok zor","easy"]');
    expect(loadLevels()).toEqual(DEFAULT_LEVELS);
  });

  it("rakipler ayrı ayrı ayarlanabilir", () => {
    const store = setup();
    const toggle = screen.getByRole("button", { name: t.perOpponent });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(within(opponentGroup(1)).getByRole("radio", { name: strings.difficulty.expert }));
    fireEvent.click(within(opponentGroup(2)).getByRole("radio", { name: strings.difficulty.medium }));
    expect(within(opponentGroup(1)).getByRole("radio", { name: strings.difficulty.expert })).toHaveAttribute("aria-checked", "true");
    // Karışık seviyede ana listede seçili seviye yok.
    expect(within(levelGroup()).queryAllByRole("radio", { checked: true })).toHaveLength(0);

    fireEvent.click(toggle);
    expect(screen.getByText(t.mixedLevels)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: t.start }));
    expect(store.getState().session!.seats.map((s) => s.difficulty)).toEqual([null, "hard", "expert", "medium"]);
  });

  it("ana listeden seviye seçmek ayrı ayarları sıfırlar", () => {
    const store = setup();
    fireEvent.click(screen.getByRole("button", { name: t.perOpponent }));
    fireEvent.click(within(opponentGroup(0)).getByRole("radio", { name: strings.difficulty.hard }));
    fireEvent.click(within(levelGroup()).getByRole("radio", { name: new RegExp(strings.difficulty.medium) }));
    expect(within(opponentGroup(0)).getByRole("radio", { name: strings.difficulty.medium })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("button", { name: t.start }));
    expect(store.getState().session!.seats.map((s) => s.difficulty)).toEqual([null, "medium", "medium", "medium"]);
  });
});
