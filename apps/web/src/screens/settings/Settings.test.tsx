import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../../App";
import { memorySlot } from "../../game/saveSlot";
import { createGameStore, type GameStore } from "../../game/store";
import { GameStoreProvider } from "../../game/useGame";
import { strings } from "../../i18n";

const t = strings.settings;

function setup(): GameStore {
  const store = createGameStore({ coach: () => null, slot: memorySlot(), seed: () => 5, settings: { speed: "normal" } });
  render(
    <GameStoreProvider store={store}>
      <App />
    </GameStoreProvider>,
  );
  return store;
}

beforeEach(() => localStorage.clear());

describe("Ayarlar", () => {
  it("ana menüdeki dişliyle açılır, geri ana menüye döner", () => {
    const store = setup();
    fireEvent.click(screen.getByRole("button", { name: strings.app.settings }));
    expect(store.getState().screen).toBe("settings");
    expect(screen.getByRole("heading", { name: t.title })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: strings.app.back }));
    expect(store.getState().screen).toBe("menu");
  });

  it("anahtarlar ve seçimler ayarı değiştirir ve kaydeder", () => {
    const store = setup();
    act(() => store.getState().openSettings("king"));
    for (const [name, key] of [
      [t.sound, "sound"],
      [t.vibration, "vibration"],
      [t.reduceMotion, "reduceMotion"],
      [t.bigIndices, "bigIndices"],
    ] as const) {
      const sw = screen.getByRole("switch", { name });
      const before = store.getState().settings[key];
      expect(sw).toHaveAttribute("aria-checked", String(before));
      fireEvent.click(sw);
      expect(store.getState().settings[key]).toBe(!before);
      expect(screen.getByRole("switch", { name })).toHaveAttribute("aria-checked", String(!before));
    }
    fireEvent.click(within(screen.getByRole("radiogroup", { name: t.playStyle })).getByRole("radio", { name: t.playStyles.drag }));
    fireEvent.click(within(screen.getByRole("radiogroup", { name: t.animSpeed })).getByRole("radio", { name: "6" }));
    expect(store.getState().settings.animSpeed).toBe(6);
    fireEvent.click(within(screen.getByRole("radiogroup", { name: t.speed })).getByRole("radio", { name: t.speeds.instant }));
    // Anında seçilince hız seçimi gizlenir.
    expect(screen.queryByRole("radiogroup", { name: t.animSpeed })).toBeNull();
    fireEvent.click(within(screen.getByRole("radiogroup", { name: t.suitOrder })).getByRole("radio", { name: t.suitOrderLabels.HSDC }));
    fireEvent.click(within(screen.getByRole("radiogroup", { name: t.rankOrder })).getByRole("radio", { name: t.rankOrders.asc }));
    expect(store.getState().settings).toMatchObject({ playStyle: "drag", speed: "instant", suitOrder: "HSDC", rankOrder: "asc" });
    expect(JSON.parse(localStorage.getItem("king.settings")!)).toMatchObject({ playStyle: "drag", speed: "instant" });
  });

  it("ana menüden yalnız ortak ayarlar; oyunun içinden o oyunun ayarları da görünür", () => {
    const store = setup();
    const visible = (name: string) => screen.queryByText(name) !== null;
    act(() => store.getState().openSettings(null));
    expect(screen.getByText(t.commonOnly)).toBeInTheDocument();
    expect([t.sound, t.speed, t.textSize, t.infoTexts, t.training].every(visible)).toBe(true);
    expect([t.decks, t.bigIndices, t.tileShapes, t.suitOrder, t.playStyle, t.yuzBirWarn, t.tavlaConfirm, t.tableRules, t.hand].some(visible)).toBe(false);
    act(() => store.getState().closeScreen());

    act(() => store.getState().openSettings("yuzBir"));
    expect(screen.queryByText(t.commonOnly)).toBeNull();
    expect([t.tileShapes, t.playStyle, t.yuzBirWarn, t.sound].every(visible)).toBe(true);
    expect([t.decks, t.bigIndices, t.suitOrder, t.rankOrder, t.tavlaConfirm, t.tableRules].some(visible)).toBe(false);
    act(() => store.getState().closeScreen());

    act(() => store.getState().openSettings("tavla"));
    expect([t.tavlaConfirm, strings.tavlaLook.skin, strings.tavlaLook.dice, strings.tavlaLook.names].every(visible)).toBe(true);
    expect([t.hand, t.decks, t.tileShapes, t.playStyle, t.yuzBirWarn].some(visible)).toBe(false);
    act(() => store.getState().closeScreen());

    act(() => store.getState().openSettings("pisti"));
    expect([t.decks, t.bigIndices, t.suitOrder, t.rankOrder, t.playStyle].every(visible)).toBe(true);
    expect([t.tileShapes, t.yuzBirWarn, t.tavlaConfirm, t.tableRules, strings.tavlaLook.skin].some(visible)).toBe(false);
  });

  it("Hareketi azalt sayfaya işlenir", () => {
    const store = setup();
    act(() => store.getState().updateSettings({ reduceMotion: true }));
    expect(document.documentElement).toHaveAttribute("data-reduce-motion");
    act(() => store.getState().updateSettings({ reduceMotion: false }));
    expect(document.documentElement).not.toHaveAttribute("data-reduce-motion");
  });

  it("Kart desenleri: seçim uygulanınca kaydedilir ve CSS değişkenlerine yazılır; geri dönmek seçimi atar", () => {
    const store = setup();
    act(() => store.getState().openSettings("king"));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(t.decks) }));
    expect(store.getState().screen).toBe("decks");

    fireEvent.click(screen.getByRole("radio", { name: new RegExp(strings.decks.names.cini) }));
    fireEvent.click(screen.getByRole("button", { name: strings.app.back }));
    expect(store.getState().settings.deck).toBe("classic");
    expect(store.getState().screen).toBe("settings");

    fireEvent.click(screen.getByRole("button", { name: new RegExp(t.decks) }));
    fireEvent.click(screen.getByRole("radio", { name: new RegExp(strings.decks.names.tezhip) }));
    fireEvent.click(screen.getByRole("switch", { name: t.bigIndices }));
    fireEvent.click(screen.getByRole("button", { name: strings.decks.apply }));
    expect(store.getState().settings).toMatchObject({ deck: "tezhip", bigIndices: true });
    expect(store.getState().screen).toBe("settings");
    expect(document.documentElement.style.getPropertyValue("--deck-red")).toBe("#A3262F");
    expect(document.documentElement.style.getPropertyValue("--deck-rank-scale")).toBe("1.3");
  });

  it("masadaki menüden açılır, geri masaya döner", () => {
    const store = setup();
    act(() => store.getState().startGame({ selectionMode: "secmeli", levels: ["easy", "easy", "easy"] }));
    fireEvent.click(screen.getByRole("button", { name: strings.table.menu }));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(strings.tableMenu.settings) }));
    expect(store.getState().screen).toBe("settings");
    act(() => store.getState().openScreen("decks"));
    act(() => store.getState().closeScreen());
    act(() => store.getState().closeScreen());
    expect(store.getState().screen).toBe("table");
  });
});
