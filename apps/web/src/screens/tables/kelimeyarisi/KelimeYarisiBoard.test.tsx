import type { KelimeYarisiView } from "@king/games";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../../../game/settings";
import { createGameStore } from "../../../game/store";
import { memorySlot } from "../../../game/saveSlot";
import { GameStoreProvider } from "../../../game/useGame";
import { strings } from "../../../i18n";
import { KelimeYarisiBoard, settle } from "./KelimeYarisiBoard";
import { WordRaceBoard } from "./WordRaceBoard";

const view = (question: number, patch: Partial<KelimeYarisiView> = {}) =>
  ({
    players: 2,
    me: 0,
    turn: null,
    phase: "play",
    round: 0,
    scores: [0, 0],
    events: [],
    result: null,
    winners: null,
    rules: { words: 8, time: 60, categories: "all", level: "all" },
    stage: "solve",
    question,
    letters: question === 0 ? "kalp" : "masa",
    gap: 0,
    category: null,
    clock: 0,
    limit: 60_000,
    hint: [null, null, null, null],
    found: [null, null],
    word: null,
    passed: [],
    times: [0, 0],
    wrong: null,
    answers: null,
    gained: null,
    meaning: null,
    ...patch,
  }) as unknown as KelimeYarisiView;

const board = (question: number, patch: Partial<KelimeYarisiView> = {}, act = vi.fn(), Board = KelimeYarisiBoard as typeof WordRaceBoard) => (
  <GameStoreProvider store={store}>
    <Board view={view(question, patch)} seats={{ names: ["Sen", "Sabri"], note: () => null, timer: null }} canAct act={act} settings={DEFAULT_SETTINGS} say={vi.fn()} />
  </GameStoreProvider>
);
let store: ReturnType<typeof createGameStore>;
const shuffle = () => screen.getByRole("button", { name: /^Karıştır/ });

beforeEach(() => {
  vi.useFakeTimers();
  store = createGameStore({ coach: () => null, slot: memorySlot(), seed: () => 1 });
});
afterEach(() => vi.useRealTimers());

describe("Kelime Yarışı masası", () => {
  it("Karıştır her basışta daha uzun bekletir; yeni kelimede bekleme baştan başlar", () => {
    const { rerender } = render(board(0));
    for (const wait of [3000, 5000, 7000, 9000, 9000]) {
      expect(shuffle()).toBeEnabled();
      fireEvent.click(shuffle());
      expect(shuffle()).toBeDisabled();
      act(() => void vi.advanceTimersByTime(wait - 200));
      expect(shuffle()).toBeDisabled();
      act(() => void vi.advanceTimersByTime(300));
    }
    fireEvent.click(shuffle());
    expect(shuffle()).toBeDisabled();
    rerender(board(1));
    expect(shuffle()).toBeEnabled();
    fireEvent.click(shuffle());
    act(() => void vi.advanceTimersByTime(3100));
    expect(shuffle()).toBeEnabled();
  });

  it("silme tuşu son harfi geri alır; harf yokken kapalıdır", () => {
    render(board(0));
    const erase = screen.getByRole("button", { name: strings.kelimeYarisi.erase });
    expect(erase).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "K" }));
    fireEvent.click(screen.getByRole("button", { name: "A" }));
    expect(screen.getAllByRole("button", { name: /harfini geri al/ })).toHaveLength(2);
    fireEvent.click(erase);
    expect(screen.getAllByRole("button", { name: /harfini geri al/ })).toHaveLength(1);
    fireEvent.click(erase);
    expect(erase).toBeDisabled();
  });

  it("ikili kelimenin uzunlukları söylenir, kategori gelince harflerin üstünde yazar", () => {
    const two = { letters: "tuanyısuş", gap: 5, hint: Array.from({ length: 9 }, () => null) };
    const { rerender, container } = render(board(0, two));
    expect(screen.getByRole("group", { name: "Cevap yerleri. İki kelime: 5 ve 4 harf" })).toBeInTheDocument();
    expect(container.querySelector('[data-words="2"]')!.children).toHaveLength(2);
    expect(screen.queryByText(/^Kategori:/)).toBeNull();
    rerender(board(0, { ...two, category: "mutfak" }));
    expect(screen.getByText("Kategori: Mutfak ve yemek")).toBeInTheDocument();
    rerender(board(0, { ...two, category: "eylem" }));
    expect(screen.getByText("Kategori: Eylem")).toBeInTheDocument();
  });

  it("ipucu harfi yerine oturur, kalkmaz; oyuncunun harfleri yerinde kalır", () => {
    const { rerender } = render(board(0));
    fireEvent.click(screen.getByRole("button", { name: "A" }));
    fireEvent.click(screen.getByRole("button", { name: "L" }));
    // K ilk yere oturur: oradaki A geri döner, L ikinci yerde kalır.
    rerender(board(0, { hint: ["k", null, null, null] }));
    expect(screen.getByRole("img", { name: "1. harf K" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /harfini geri al/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "A" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "K" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: strings.kelimeYarisi.erase }));
    expect(screen.getByRole("img", { name: "1. harf K" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: strings.kelimeYarisi.erase })).toBeDisabled();
  });

  it("son boş yeri ipucu doldurunca kelime kendiliğinden bir kez denenir", () => {
    const guess = vi.fn();
    const { rerender } = render(board(0, { hint: ["k", null, null, null] }, guess));
    fireEvent.click(screen.getByRole("button", { name: "A" }));
    fireEvent.click(screen.getByRole("button", { name: "L" }));
    expect(guess).not.toHaveBeenCalled();
    rerender(board(0, { hint: ["k", null, null, "p"] }, guess));
    rerender(board(0, { hint: ["k", null, null, "p"] }, guess));
    expect(guess.mock.calls).toEqual([[{ type: "guess", word: "kalp" }]]);
  });

  it("aynı harften iki tane varsa ipucu oyuncunun doğru yerdeki harfini almaz", () => {
    const letters = [..."msaa"];
    expect(settle([0, 2, null, null], [null, null, null, "a"], letters)).toEqual([0, 2, null, 3]);
    expect(settle([2, 3, null, null], ["m", null, null, "a"], letters)).toEqual([0, 3, null, 2]);
    expect(settle([null, null, null, null], [null, "a", null, "a"], letters)).toEqual([null, 2, null, 3]);
  });

  it("Word Race: büyük harfler İngilizce, kategori ve anlam yazar", () => {
    const word = { letters: "milk", hint: [null, null, null, null] };
    const { rerender } = render(board(0, { ...word, category: "food" }, vi.fn(), WordRaceBoard));
    expect(screen.getByRole("button", { name: "I" })).toBeInTheDocument();
    expect(screen.getByText("Category: Food & Drink")).toBeInTheDocument();
    rerender(board(0, { ...word, stage: "reveal", answers: ["milk"], gained: [0, 0], meaning: "süt" }, vi.fn(), WordRaceBoard));
    expect(screen.getByRole("group", { name: "MILK" })).toBeInTheDocument();
    expect(screen.getByText("süt")).toBeInTheDocument();
  });
});
