/**
 * M4 kabul ölçütü: "Bütün destekler açılıp kapanıyor" (SPEC §9). Her destek için açık ve kapalı
 * durumda masada görünen etki denetlenir. Koç yayında gizli (`COACH_ENABLED`); koça dayanan testler
 * onu açıp dener ki kod geri açılabilir kalsın. Diğerleri yayındaki ayarla çalışır.
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "../../App";
import { memorySlot } from "../../game/saveSlot";
import { HUMAN_SEAT } from "../../game/session";
import { createGameStore, type GameStore } from "../../game/store";
import type { Supports, TrainingSettings } from "../../game/training";
import { GameStoreProvider } from "../../game/useGame";
import { strings } from "../../i18n";
import { TRAINING_OFF, quickCoach, trainingWith } from "../../test/coach";

const COACH = { coachEnabled: true };

function setup(training: TrainingSettings, { start = true, coachEnabled }: { start?: boolean; coachEnabled?: boolean } = {}): GameStore {
  const store = createGameStore({
    slot: memorySlot(),
    seed: () => 777,
    coach: quickCoach,
    coachEnabled,
    training,
    storage: undefined,
    settings: { speed: "instant" },
  });
  render(
    <GameStoreProvider store={store}>
      <App />
    </GameStoreProvider>,
  );
  if (start) act(() => store.getState().startGame({ selectionMode: "naturel", levels: ["easy", "easy", "easy"] }));
  return store;
}

const handButtons = () => screen.queryAllByRole("button").filter((b) => b.dataset.playable !== undefined);
const playable = () => handButtons().filter((b) => b.dataset.playable === "true");
const handSize = (store: GameStore) => store.getState().session!.state.hands[HUMAN_SEAT].length;

/** Sıra insana gelene kadar bekler. */
async function myTurn() {
  await waitFor(() => expect(playable().length).toBeGreaterThan(0), { timeout: 3000 });
}

/** İlk oynanabilir kartı oynar (dokun-seç, tekrar dokun). */
function playOne() {
  const card = playable()[0]!;
  fireEvent.click(card);
  fireEvent.click(card);
}

/** El bitene kadar oynar; her insan sırasında `check` çağrılır. */
async function playHand(check: () => void = () => {}) {
  for (let i = 0; i < 40; i++) {
    let done = false;
    await waitFor(
      () => {
        done =
          screen.queryByRole("button", { name: strings.summary.nextHand }) !== null ||
          screen.queryByRole("heading", { name: strings.analysis.title }) !== null;
        if (!done && playable().length === 0) throw new Error("bekleniyor");
      },
      { timeout: 3000 },
    );
    check();
    if (done) return;
    playOne();
  }
  throw new Error("El bitmedi");
}

const only = (key: keyof Supports, on: boolean, rest: Partial<TrainingSettings> = {}) =>
  trainingWith({ ...TRAINING_OFF.supports, dimIllegal: false, [key]: on }, rest);

describe("eğitici destekler masada açılıp kapanır", () => {
  it("1. Önerilen kart (Hemen): balon, yükselen kart, Neden? paneli, kendim seçeyim", async () => {
    setup(only("suggestion", true), COACH);
    await myTurn();
    const balloon = await screen.findByTestId("coach-balloon");
    expect(balloon).toHaveTextContent(strings.coach.suggestion);
    expect(handButtons().filter((b) => b.dataset.suggested === "true")).toHaveLength(1);
    expect(screen.getByRole("button", { name: strings.table.coach })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(within(balloon).getByRole("button", { name: strings.coach.why }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(strings.coach.options)).toBeInTheDocument();
    expect(within(dialog).getAllByRole("listitem").length).toBeGreaterThan(1);
    fireEvent.click(within(dialog).getByRole("button", { name: strings.coach.selfChoose }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByTestId("coach-balloon")).toBeNull();
  });

  it("1. Neden? panelinden önerilen kart oynanır", async () => {
    const store = setup(only("suggestion", true), COACH);
    await myTurn();
    fireEvent.click(within(await screen.findByTestId("coach-balloon")).getByRole("button", { name: strings.coach.why }));
    const best = (store.getState().advice!.advice as { best: string }).best;
    const before = handSize(store);
    const play = within(screen.getByRole("dialog"))
      .getAllByRole("button")
      .find((b) => b.textContent?.includes("oyna"))!;
    fireEvent.click(play);
    expect(handSize(store)).toBe(before - 1);
    expect(store.getState().session!.state.hands[HUMAN_SEAT]).not.toContain(best);
  });

  it("1. Sorunca: öneri koç düğmesine basınca gelir", async () => {
    setup(only("suggestion", true, { timing: "onRequest" }), COACH);
    await myTurn();
    expect(screen.queryByTestId("coach-balloon")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: strings.table.coach }));
    expect(await screen.findByTestId("coach-balloon")).toBeInTheDocument();
  });

  it("1. Kapalı: balon yok, koç düğmesi nedenini söyler", async () => {
    setup(only("suggestion", false, {}), COACH);
    await myTurn();
    expect(screen.queryByTestId("coach-balloon")).toBeNull();
    const coach = screen.getByRole("button", { name: strings.table.coach });
    expect(coach).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(coach);
    expect(screen.getByRole("status")).toHaveTextContent(strings.table.coachOff);
  });

  it.each([true, false])("2. Oynanamaz kartları soluklaştır (%s)", async (on) => {
    setup(only("dimIllegal", on));
    let seen = false;
    await playHand(() => {
      const illegal = handButtons().filter((b) => b.dataset.playable === "false");
      if (playable().length > 0 && illegal.length > 0) {
        seen = true;
        for (const b of illegal) expect(b.dataset.dim === "true").toBe(on);
      }
    });
    expect(seen).toBe(true);
  });

  it.each([true, false])("3. Kart takibi (%s)", async (on) => {
    setup(only("tracker", on));
    await myTurn();
    fireEvent.click(screen.getByRole("button", { name: /Kart takibi/ }));
    if (on) {
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getAllByRole("cell")).toHaveLength(52);
      fireEvent.click(within(dialog).getByRole("radio", { name: strings.tracker.livePlayed }));
      expect(within(dialog).getByRole("radio", { name: strings.tracker.livePlayed })).toHaveAttribute("aria-checked", "true");
    } else {
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.getByRole("status")).toHaveTextContent(strings.table.trackerOff);
    }
  });

  it.each([true, false])("4. Renk bitti göstergesi (%s)", async (on) => {
    setup(only("voids", on));
    let seen = false;
    await playHand(() => {
      if (screen.queryAllByTestId("void-badge").length > 0) seen = true;
    });
    expect(seen).toBe(on);
  });

  it.each([true, false])("5. Kalan ceza sayacı (%s)", async (on) => {
    setup(only("penaltyCounter", on));
    await myTurn();
    if (on) expect(screen.getByTestId("penalty-counter")).toHaveTextContent(/el kaldı/);
    else expect(screen.queryByTestId("penalty-counter")).toBeNull();
  });

  it.each([true, false])("6. Hamle değerlendirmesi (%s)", async (on) => {
    setup(only("moveRating", on), COACH);
    await myTurn();
    playOne();
    if (on) expect(await screen.findByTestId("move-feedback")).toBeInTheDocument();
    else expect(screen.queryByTestId("move-feedback")).toBeNull();
  });

  it.each([true, false])("7. Geri al (%s)", async (on) => {
    const store = setup(only("undo", on));
    await myTurn();
    playOne();
    expect(handSize(store)).toBe(12);
    const undo = screen.queryByRole("button", { name: strings.table.undo });
    if (!on) {
      expect(undo).toBeNull();
      return;
    }
    fireEvent.click(undo!);
    expect(handSize(store)).toBe(13);
  });

  it("El analizi: eğitici mod açıkken el sonunda; 'El analizi' çalışma türünde kendiliğinden açılır", async () => {
    setup(trainingWith({}, { study: "analysis" }), COACH);
    await playHand();
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: strings.analysis.title })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: strings.app.close }));
    expect(screen.getByRole("button", { name: strings.analysis.open })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: strings.analysis.open }));
    expect(screen.getByRole("heading", { name: strings.analysis.title })).toBeInTheDocument();
  });

  it("bütün destekler kapalıyken el sonunda analiz düğmesi yok", async () => {
    setup(TRAINING_OFF, COACH);
    await playHand();
    expect(screen.getByRole("button", { name: strings.summary.nextHand })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: strings.analysis.open })).toBeNull();
  });

  it("koç gizli: eski kayıtta açık olsa da balon, koç düğmesi, hamle notu ve el analizi yok; kart takibi ve sayaç var", async () => {
    const store = setup(trainingWith({ moveRating: true }, { study: "analysis" }));
    await myTurn();
    expect(screen.getByTestId("penalty-counter")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Kart takibi/ })).toBeInTheDocument();
    await playHand(() => {
      expect(screen.queryByRole("button", { name: strings.table.coach })).toBeNull();
      expect(screen.queryByTestId("coach-balloon")).toBeNull();
      expect(screen.queryByTestId("move-feedback")).toBeNull();
      expect(handButtons().filter((b) => b.dataset.suggested === "true")).toHaveLength(0);
    });
    expect(screen.getByRole("button", { name: strings.summary.nextHand })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: strings.analysis.open })).toBeNull();
    expect(store.getState().advice).toBeNull();
  });
});

describe("Yardımcılar ekranı", () => {
  it("ana menüden açılır: yalnız açma/kapama listesi ve dersler; yeni oyun kısayolu sayıyı gösterir", () => {
    const store = setup(trainingWith(), { start: false });
    fireEvent.click(screen.getByRole("button", { name: new RegExp(strings.menu.tutor) }));
    expect(screen.getByRole("heading", { name: "Yardımcılar" })).toBeInTheDocument();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(screen.getAllByRole("switch").map((b) => b.getAttribute("aria-labelledby"))).toEqual(
      ["dimIllegal", "tracker", "voids", "penaltyCounter", "undo"].map((k) => `support-${k}`),
    );
    expect(document.body.textContent).not.toMatch(/koç|öneri/i);
    expect(screen.getByRole("button", { name: new RegExp(strings.training.studies.rulesTour) })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: new RegExp(strings.training.studies.puzzles) })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("switch", { name: strings.training.supportNames.undo }));
    expect(store.getState().training.supports.undo).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: strings.training.play }));
    expect(screen.getByRole("button", { name: /Yardımcılar/ })).toHaveTextContent("5 tanesi açık");
  });

  it("koç açıkken seviye, destek ve zamanlama değişir; yeni oyun kısayolu sayıyı gösterir", () => {
    const store = setup(trainingWith(), { start: false, coachEnabled: true });
    fireEvent.click(screen.getByRole("button", { name: new RegExp(strings.menu.tutor) }));
    expect(screen.getByRole("heading", { name: strings.training.title })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: strings.training.levels.beginner })).toHaveAttribute("aria-checked", "true");

    fireEvent.click(screen.getByRole("switch", { name: strings.training.supportNames.undo }));
    expect(store.getState().training.supports.undo).toBe(true);
    expect(screen.getByRole("radio", { name: strings.training.levels.beginner })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText(strings.training.levelHints.custom)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: strings.training.levels.master }));
    expect(store.getState().training.supports.tracker).toBe(true);
    expect(store.getState().training.supports.suggestion).toBe(false);
    expect(screen.getByRole("radio", { name: strings.training.timings.immediate })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: strings.training.play }));
    expect(screen.getByRole("heading", { name: strings.newGame.title })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Yardımcılar/ })).toHaveTextContent("1 tanesi açık");
    fireEvent.click(screen.getByRole("button", { name: /Yardımcılar/ }));
    fireEvent.click(screen.getByRole("switch", { name: strings.training.supportNames.tracker }));
    fireEvent.click(screen.getByRole("button", { name: strings.app.back }));
    expect(screen.getByRole("button", { name: /Yardımcılar/ })).toHaveTextContent(strings.newGame.tutorSupportsOff);
  });

  it("masadan açılıp kapanınca oyun kaldığı yerden sürer", async () => {
    const store = setup(trainingWith());
    await myTurn();
    fireEvent.click(screen.getByRole("button", { name: strings.table.menu }));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(strings.tableMenu.training) }));
    expect(store.getState().screen).toBe("training");
    expect(screen.queryByRole("button", { name: strings.training.play })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: strings.app.back }));
    expect(store.getState().screen).toBe("table");
    await myTurn();
  });
});
