import { GAME_MODULES, type BaseView, type GameModule, type Level, type ModuleId } from "@king/games";
import { useState } from "react";
import { useTableOnline } from "./guide";

/**
 * "İpucu": yapay zekânın bu konumda oynayacağı hamle. Yalnız bilgisayara karşı (çevrimiçinde yok).
 * Görüş değişince ipucu kendiliğinden kalkar.
 */
export function useHint<M>(game: ModuleId, view: BaseView, level: Level): { readonly hint: M | null; readonly available: boolean; show(): void } {
  const online = useTableOnline();
  const [found, setFound] = useState<{ view: BaseView; move: M } | null>(null);
  return {
    available: !online,
    hint: found?.view === view ? found.move : null,
    show() {
      const module = GAME_MODULES[game] as unknown as GameModule<unknown, never, M>;
      setFound({ view, move: module.decide(view as never, level, () => 0.5) });
    },
  };
}
