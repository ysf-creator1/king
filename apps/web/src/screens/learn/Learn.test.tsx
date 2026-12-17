import { fireEvent, render, screen, act } from "@testing-library/react";
import type { CardId } from "@king/engine";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../../App";
import { memorySlot } from "../../game/saveSlot";
import { createGameStore, type GameStore } from "../../game/store";
import { GameStoreProvider } from "../../game/useGame";
import { cardName, format, strings } from "../../i18n";
import { LESSONS, PUZZLES, puzzleById } from "../../learn/content";
import { sceneLegal } from "../../learn/model";
import { openKingPage } from "../../test/menu";

const t = strings.learn;

function setup(): GameStore {
  const store = createGameStore({ coach: () => null, slot: memorySlot(), seed: () => 5, settings: { speed: "normal", playStyle: "oneTap" } });
  render(
    <GameStoreProvider store={store}>
      <App />
    </GameStoreProvider>,
  );
  return store;
}

const card = (c: CardId) => screen.getByRole("button", { name: new RegExp(`^${cardName(c)}`) });
const tap = (c: CardId) => fireEvent.click(card(c), { detail: 1 });
const next = () => screen.getByRole("button", { name: new RegExp(`^(${t.next}|${t.finish})$`) });

beforeEach(() => localStorage.clear());

describe("Kural turu", () => {
  it("King sayfasındaki Kurallar ve eğitici moddaki kartlarla açılır", () => {
    const store = setup();
    openKingPage();
    fireEvent.click(screen.getByRole("button", { name: strings.gameMenu.rules }));
    expect(store.getState().screen).toBe("lessons");
    fireEvent.click(screen.getByRole("button", { name: strings.app.back }));
    act(() => store.getState().openTraining());
    fireEvent.click(screen.getByRole("button", { name: new RegExp(strings.training.studies.puzzles) }));
    expect(store.getState().screen).toBe("puzzles");
    fireEvent.click(screen.getByRole("button", { name: strings.app.back }));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(strings.training.studies.rulesTour) }));
    expect(store.getState().screen).toBe("lessons");
  });

  it("görevli adımda Devam doğru karttan sonra açılır; yasak kart nedenini, yanlış kart açıklamasını gösterir", () => {
    const store = setup();
    act(() => store.getState().openScreen("lessons"));
    fireEvent.click(screen.getByRole("button", { name: /Kız Almaz/ }));
    fireEvent.click(next());
    // Adım 2: yerde ♦K, elde ♦Q ♦3 ♠8 → yalnız ♦Q oynanır.
    expect(next()).toBeDisabled();
    tap("D3");
    expect(screen.getByText(strings.illegal.mustDropPenalty)).toBeInTheDocument();
    expect(next()).toBeDisabled();
    tap("D12");
    expect(next()).toBeEnabled();
    fireEvent.click(next());
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${cardName("C12")}`) }), { detail: 1 });
    fireEvent.click(next());
    // Adım 4: ♣Q yasal ama kabul edilmez.
    tap("C12");
    expect(screen.getByRole("status")).toHaveTextContent(t.tryAgain);
    expect(next()).toBeDisabled();
    tap("C9");
    fireEvent.click(next());
    expect(screen.getByText(format(t.lessonDone, { title: "Kız Almaz" }))).toBeInTheDocument();
    expect(store.getState().learnProgress.lessons).toContain("kiz");
    expect(JSON.parse(localStorage.getItem("king.learn")!).lessons).toContain("kiz");
  });

  it.each(LESSONS.map((l) => [l.id, l] as const))("ders %s baştan sona oynanır", (_id, lesson) => {
    const store = setup();
    act(() => store.getState().openLesson(lesson.id));
    for (const step of lesson.steps) {
      if (step.task) {
        const pick = step.task.accept?.[0] ?? sceneLegal(step.scene!)[0]!;
        tap(pick);
      }
      fireEvent.click(next());
    }
    expect(store.getState().learnProgress.lessons).toEqual([lesson.id]);
  });
});

describe("Bulmacalar", () => {
  it("kötü kart: Hata, en iyi kart ve açıklama; ilerleme en iyi sonucu tutar", () => {
    const store = setup();
    const puzzle = puzzleById("kiz-1")!;
    act(() => store.getState().openPuzzle(puzzle.id));
    tap("C12");
    expect(screen.getByRole("status")).toHaveTextContent(t.grades.bad);
    expect(store.getState().learnProgress.puzzles["kiz-1"]).toBe("bad");
    fireEvent.click(screen.getByRole("button", { name: t.retry }));
    tap("C9");
    expect(screen.getByRole("status")).toHaveTextContent(t.grades.best);
    expect(store.getState().learnProgress.puzzles["kiz-1"]).toBe("best");
    fireEvent.click(screen.getByRole("button", { name: t.retry }));
    tap("C3");
    expect(screen.getByRole("status")).toHaveTextContent(t.grades.good);
    expect(store.getState().learnProgress.puzzles["kiz-1"]).toBe("best");
  });

  it("sonraki bulmacaya geçilir; listede derece görünür", () => {
    const store = setup();
    act(() => store.getState().openScreen("puzzles"));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(PUZZLES[0]!.title) }));
    const best = Object.entries(PUZZLES[0]!.grades).find(([, g]) => g === "best")![0] as CardId;
    tap(best);
    fireEvent.click(screen.getByRole("button", { name: t.nextPuzzle }));
    expect(store.getState().learnId).toBe(PUZZLES[1]!.id);
    expect(screen.getByRole("heading", { name: PUZZLES[1]!.title })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: strings.app.back }));
    expect(screen.getByText(format(t.solvedCount, { n: 1, total: PUZZLES.length }))).toBeInTheDocument();
    expect(screen.getByText(t.gradeShort.best)).toBeInTheDocument();
  });
});
