/** Geri tuşunu uygulamanın ekranlarına bağlar (derinlik ve "bir adım geri"). */
import type { GameStore, GameStoreState } from "../game/store";
import type { OnlineStore } from "../online/store";
import type { NavSource } from "./history";
import { closeTopLayer, layerCount, subscribeLayers } from "./layers";

/** Ana ekrandan kaç ekran içerideyiz. Yığının tabanı ana ekran değilse (masa, davet) altında o sayılır. */
export function screenDepth({ screen, screenStack }: Pick<GameStoreState, "screen" | "screenStack">): number {
  if (screenStack.length === 0) return screen === "menu" ? 0 : 1;
  return screenStack[0] === "menu" ? screenStack.length : screenStack.length + 1;
}

/** Ekranın geri düğmesiyle aynı iş: masada oyun kayıtlı kalır, çevrimiçi odada koltuk saklanır. */
export function backFromScreen(game: GameStore, online: OnlineStore): void {
  const state = game.getState();
  switch (state.screen) {
    case "table":
      state.leaveTable();
      return;
    case "online":
      leaveOnlineScreen(game, online);
      return;
    case "training":
      state.closeTraining();
      return;
    default:
      state.closeScreen();
  }
}

/** Çevrimiçi bölümden çıkış: odadaysa oda açık kalır ve ana ekrana dönülür ("Çevrimiçi odaya dön"). */
export function leaveOnlineScreen(game: GameStore, online: OnlineStore): void {
  if (online.getState().session !== null) {
    online.getState().suspend();
    game.getState().goTo("menu");
    return;
  }
  online.getState().clearProblem();
  game.getState().closeScreen();
}

export function appNav(game: GameStore, online: OnlineStore): NavSource {
  return {
    depth: () => screenDepth(game.getState()) + layerCount(),
    back: () => {
      if (!closeTopLayer()) backFromScreen(game, online);
    },
    subscribe(listener) {
      const offGame = game.subscribe((next, prev) => {
        if (next.screen !== prev.screen || next.screenStack !== prev.screenStack) listener();
      });
      const offLayers = subscribeLayers(listener);
      return () => {
        offGame();
        offLayers();
      };
    },
  };
}
