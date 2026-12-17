import { act, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memorySlot } from "../game/saveSlot";
import { createGameStore, type GameStore } from "../game/store";
import { createOnlineStore, type OnlineStore } from "../online/store";
import { appNav, screenDepth } from "./appNav";
import { attachHistory } from "./history";
import { closeTopLayer, layerCount, useBackLayer } from "./layers";

/**
 * Tarayıcı geçmişinin taklidi: jsdom'un paylaşılan geçmişi testler arasında sızar. Gerçek
 * tarayıcıdaki davranışı `e2e/navigation.spec.ts` dener.
 */
class FakeWindow extends EventTarget {
  entries: unknown[] = [null];
  index = 0;
  exited = false;
  readonly history: Pick<History, "state" | "go" | "pushState">;
  constructor(entries: unknown[] = [null]) {
    super();
    this.entries = entries;
    this.index = entries.length - 1;
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    this.history = {
      get state() {
        return self.entries[self.index];
      },
      pushState(state: unknown) {
        self.entries = [...self.entries.slice(0, self.index + 1), state];
        self.index++;
      },
      go(delta = 0) {
        const next = self.index + delta;
        if (next < 0) self.exited = true;
        if (next < 0 || next >= self.entries.length) return;
        setTimeout(() => {
          self.index = next;
          self.dispatchEvent(Object.assign(new Event("popstate"), { state: self.entries[next] }));
        }, 5);
      },
    };
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 40));

function setup(win = new FakeWindow()): { win: FakeWindow; game: GameStore; online: OnlineStore; detach: () => void } {
  const game = createGameStore({ coach: () => null, slot: memorySlot(), seed: () => 5, settings: { speed: "normal" } });
  const online = createOnlineStore({ url: null });
  const detach = attachHistory(appNav(game, online), win as unknown as Window);
  return { win, game, online, detach };
}

beforeEach(() => {
  localStorage.clear();
  while (closeTopLayer());
});

describe("telefonun geri tuşu", () => {
  it("her ekran geçmişe bir kayıt ekler; geri tuşu bir önceki ekrana döner, ana ekranda uygulamadan çıkar", async () => {
    const { win, game, detach } = setup();
    game.getState().openSection("cards");
    await settle();
    game.getState().openGame("king");
    await settle();
    game.getState().openScreen("stats");
    await settle();
    expect(win.index).toBe(3);

    for (const screen of ["game", "section", "menu"]) {
      win.history.go(-1);
      await settle();
      expect(game.getState().screen).toBe(screen);
    }
    expect(win.index).toBe(0);
    win.history.go(-1);
    expect(win.exited).toBe(true);
    detach();
  });

  it("uygulama içinden geri dönünce geçmiş de kısalır", async () => {
    const { win, game, detach } = setup();
    game.getState().openSection("cards");
    game.getState().openGame("king");
    await settle();
    expect(win.index).toBe(2);
    game.getState().closeScreen();
    await settle();
    expect(win.index).toBe(1);
    // Masaya geçince yığın sıfırlanır: geri tuşu masadan ana ekrana döner ve oyun kayıtlı kalır.
    game.getState().openGame("king");
    game.getState().startGame({ selectionMode: "naturel", levels: ["easy", "easy", "easy"] });
    await settle();
    expect(win.index).toBe(1);
    win.history.go(-1);
    await settle();
    expect(game.getState().screen).toBe("menu");
    expect(game.getState().saved).not.toBeNull();
    detach();
  });

  it("açık panel önce kapanır; ileri tuşu ekranı değiştirmez", async () => {
    const { win, game, detach } = setup();
    game.getState().openScreen("settings");
    const close = vi.fn();
    function Panel() {
      useBackLayer(close);
      return null;
    }
    const view = render(<Panel />);
    await act(settle);
    expect(win.index).toBe(2);
    win.history.go(-1);
    await act(settle);
    expect(close).toHaveBeenCalledOnce();
    expect(game.getState().screen).toBe("settings");
    view.unmount();
    expect(layerCount()).toBe(0);

    win.history.go(1);
    await settle();
    expect(win.index).toBe(1);
    expect(game.getState().screen).toBe("settings");
    detach();
  });

  it("ekran açılır açılmaz geri basılırsa yalnız bir adım gidilir", async () => {
    const { win, game, detach } = setup();
    game.getState().openSection("cards");
    game.getState().openGame("king");
    await settle();
    // Yeni ekranın kaydı henüz geçmişe yazılmadan geri olayı gelir.
    game.getState().openScreen("stats");
    win.index = 1;
    win.dispatchEvent(Object.assign(new Event("popstate"), { state: win.entries[1] }));
    await settle();
    expect(game.getState().screen).toBe("game");
    expect(win.index).toBe(2);
    detach();
  });

  it("sayfa yenilenince eski kayıtlar geri alınır", async () => {
    const { win, game, detach } = setup(new FakeWindow([null, { depth: 1 }, { depth: 2 }]));
    await settle();
    expect(win.index).toBe(0);
    expect(game.getState().screen).toBe("menu");
    detach();
  });

  it("üst üste binen iki geri gidiş kullanıcının geri basması sayılmaz", async () => {
    const { win, game, detach } = setup(new FakeWindow([null, { depth: 1 }, { depth: 2 }, { depth: 3 }]));
    game.getState().openSection("cards");
    game.getState().openGame("king");
    // Açılışta 3 → 0 gidişi beklenirken, önceki açılıştan kalan 3 → 2 gidişinin olayı gelir.
    win.dispatchEvent(Object.assign(new Event("popstate"), { state: { depth: 2 } }));
    await settle();
    expect(game.getState().screen).toBe("game");
    expect(win.index).toBe(2);
    detach();
  });

  it("derinlik: yığının tabanı ana ekran değilse o da sayılır", () => {
    expect(screenDepth({ screen: "menu", screenStack: [] })).toBe(0);
    expect(screenDepth({ screen: "table", screenStack: [] })).toBe(1);
    expect(screenDepth({ screen: "settings", screenStack: ["table"] })).toBe(2);
    expect(screenDepth({ screen: "newGame", screenStack: ["menu", "game"] })).toBe(2);
  });
});
