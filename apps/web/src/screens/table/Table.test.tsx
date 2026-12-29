import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "../../App";
import { createGameStore, type GameStore, type HeldTrick } from "../../game/store";
import { memorySlot } from "../../game/saveSlot";
import { GameStoreProvider } from "../../game/useGame";
import { formatScore, strings } from "../../i18n";
import { CLASSIC_RULES, createGame, handUnits, unitsTaken, viewFor, SEATS, type PlayerView } from "@king/engine";
import { DEFAULT_SETTINGS } from "../../game/settings";
import { TableView } from "./Table";
import { openKingPage } from "../../test/menu";

function setup(): GameStore {
  const store = createGameStore({ coach: () => null, slot: memorySlot(), seed: () => 777, settings: { speed: "instant", playStyle: "tap" } });
  render(
    <GameStoreProvider store={store}>
      <App />
    </GameStoreProvider>,
  );
  return store;
}

function playableCards(): HTMLElement[] {
  return screen.queryAllByRole("button").filter((b) => b.dataset.playable === "true");
}

/** İnsan bir karar verene kadar bekler ve verir. El bitince true döner. */
async function humanStep(store: GameStore): Promise<boolean> {
  let done = false;
  await waitFor(
    () => {
      const summary = screen.queryByRole("button", { name: strings.summary.nextHand });
      const select = screen.queryByRole("heading", { name: strings.select.title });
      const redeal = screen.queryByRole("button", { name: strings.table.keepHand });
      if (!summary && !select && !redeal && playableCards().length === 0) throw new Error("bekleniyor");
    },
    { timeout: 3000 },
  );
  if (screen.queryByRole("button", { name: strings.summary.nextHand })) {
    done = true;
  } else if (screen.queryByRole("button", { name: strings.table.keepHand })) {
    fireEvent.click(screen.getByRole("button", { name: strings.table.keepHand }));
  } else if (screen.queryByRole("heading", { name: strings.select.title })) {
    const options = screen.queryAllByRole("radio").filter((r) => !(r as HTMLButtonElement).disabled);
    fireEvent.click(options[0]!);
    const confirm = screen.getAllByRole("button").find((b) => b.className.includes("primary"))!;
    fireEvent.click(confirm);
  } else {
    const before = store.getState().session!.state.hands[0].length;
    const card = playableCards()[0]!;
    fireEvent.click(card);
    expect(card.getAttribute("aria-label")).toContain(strings.table.selectedCard);
    fireEvent.click(card);
    expect(store.getState().session!.state.hands[0].length).toBe(before - 1);
  }
  return done;
}

describe("oyun masası", () => {
  it("menüden yeni oyuna girer ve bir el sonuna kadar oynanır", async () => {
    const store = setup();
    openKingPage();
    fireEvent.click(screen.getByRole("button", { name: strings.gameMenu.tableSettings }));
    expect(screen.getByRole("heading", { name: strings.newGame.title })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: strings.newGame.start }));
    expect(screen.getByRole("group", { name: strings.table.yourHand })).toBeInTheDocument();

    let finished = false;
    for (let i = 0; i < 40 && !finished; i++) {
      // Çay bardağı el boyunca kontratı seçenin plakasında durur.
      expect(screen.getByRole("img", { name: strings.table.starter }).closest("[data-seat]")).toHaveAttribute("data-seat", String(store.getState().session!.state.selector));
      finished = await humanStep(store);
    }
    expect(finished).toBe(true);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: /El 1 bitti/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: strings.summary.nextHand }));
    await waitFor(() => expect(store.getState().session!.state.handIndex).toBe(1));
  });

  it("plakalar alınan/en çok sayısını ve el içi puanı gösterir", async () => {
    const store = setup();
    openKingPage();
    fireEvent.click(screen.getByRole("button", { name: strings.gameMenu.tableSettings }));
    fireEvent.click(screen.getByRole("button", { name: strings.newGame.start }));
    let checked = 0;
    for (let i = 0; i < 40 && checked < 3; i++) {
      if (await humanStep(store)) break;
      const view = viewFor(store.getState().session!.state, 0);
      if (view.phase !== "play" || view.contract === null || view.trickHistory.length === 0) continue;
      const taken = unitsTaken(view.contract, view.trickHistory);
      for (const seat of SEATS) {
        const plate = document.querySelector<HTMLElement>(`[data-seat="${seat}"]`)!;
        expect(plate.textContent).toContain(`${taken[seat]}/${handUnits(view.contract)}`);
        expect(plate.textContent).toContain(formatScore(view.totals[seat] + view.handScores[seat]));
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("oynanamaz karta dokununca nedenini söyler", async () => {
    const store = setup();
    act(() => store.getState().startGame({ selectionMode: "naturel", levels: ["easy", "easy", "easy"] }));
    // Naturel düzende ilk el El Almaz: sıra insana gelene kadar bekle, oynanamaz kart varsa dokun.
    for (let i = 0; i < 13; i++) {
      await waitFor(() => expect(playableCards().length).toBeGreaterThan(0), { timeout: 3000 });
      const dim = screen.queryAllByRole("button").filter((b) => b.dataset.playable === "false");
      if (dim.length > 0) {
        fireEvent.click(dim[0]!);
        const texts = Object.values(strings.illegal) as string[];
        expect(texts).toContain(screen.getByRole("status").textContent);
        expect(dim[0]!.getAttribute("aria-label")).toContain(strings.table.unplayable);
        return;
      }
      const card = playableCards()[0]!;
      fireEvent.click(card);
      fireEvent.click(card);
    }
    throw new Error("Oynanamaz kart hiç çıkmadı");
  });

  it("alınan el toplanırken kupaya dokununca \"kupa kırılmadan\" demez", () => {
    const base = viewFor(createGame(CLASSIC_RULES, { seed: 1, firstSelector: 0 }).state, 0);
    const plays = [
      { seat: 1, card: "S3" },
      { seat: 2, card: "H4" },
      { seat: 3, card: "S5" },
      { seat: 0, card: "S9" },
    ] as const;
    const trick = { leader: 1, winner: 0, plays } as const;
    const view = { ...base, phase: "play", turn: 0, contract: "kupa", heartsBroken: true, hand: ["H7", "D4"], handCounts: [2, 2, 2, 2], currentTrick: { leader: 0, plays: [] }, trickHistory: [trick] } as unknown as PlayerView;
    const noop = () => {};
    render(
      <GameStoreProvider store={createGameStore({ coach: () => null, slot: memorySlot() })}>
        <TableView
          view={view}
          names={["Sen", "A", "B", "C"]}
          heldTrick={trick as unknown as HeldTrick}
          flash={null}
          settings={DEFAULT_SETTINGS}
          myTurn={false}
          selecting={false}
          offerRedeal={false}
          createdAt={0}
          actions={{ playCard: noop, selectContract: noop, requestRedeal: noop, declineRedeal: noop, nextHand: noop, toMenu: noop }}
          coach={null}
          renderMenu={() => null}
        />
      </GameStoreProvider>,
    );
    for (const card of within(screen.getByRole("group", { name: strings.table.yourHand })).getAllByRole("button")) fireEvent.click(card);
    for (const text of Object.values(strings.illegal)) expect(screen.queryByText(text)).toBeNull();
  });
});
