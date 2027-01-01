import type { BaseView } from "@king/games";
import type { FlightHints, Phantom } from "../../components/flight/plan";

/** Yere açma olayları (101): yeni yer taşları bunları yapanın kutusundan gelir. */
const LAYS = new Set(["lay", "open", "openPairs", "add"]);

/**
 * Taş oyunlarının uçuş ipuçları (Okey, 101):
 *  - ıstakama yeni gelen taş desteden kapalı gelir (yandan aldığım taş zaten oradan kayar);
 *  - rakibin attığı ya da yere açtığı taş onun kutusundan gelir;
 *  - yandakinin aldığı taş onun kutusuna kapanarak gider;
 *  - rakibin desteden çekişi ve dağıtım kapalı taşlarla görünür.
 */
export function tileFlights(view: BaseView & { readonly hand: readonly number[] }): FlightHints {
  const lastEvent = view.events.at(-1);
  const dealing = lastEvent?.type === "deal";
  const others = Array.from({ length: view.players }, (_, seat) => seat).filter((seat) => seat !== view.me);
  const draws: Phantom[] = view.events
    .filter((e) => e.type === "draw" && e.seat !== view.me)
    .slice(-3)
    .map((e) => ({ id: `draw-${e.id}`, from: "deck", to: `seat-${e.seat}`, kind: "tile" }));
  const dealt: Phantom[] = dealing ? others.map((seat) => ({ id: `deal-${lastEvent.id}-${seat}`, from: "deck", to: `seat-${seat}`, kind: "tile", count: 4 })) : [];
  return {
    fresh: dealing,
    origin(key) {
      if (!key.startsWith("t:")) return null;
      const tile = Number(key.slice(2));
      if (view.hand.includes(tile)) return { anchor: "deck", faceDown: true };
      const event = view.events.findLast((e) => e.value === tile) ?? view.events.findLast((e) => LAYS.has(e.type));
      return event && event.seat !== view.me ? { anchor: `seat-${event.seat}` } : null;
    },
    dest(key) {
      const tile = Number(key.slice(2));
      if (lastEvent?.type === "undo" && lastEvent.seat !== view.me) return { anchor: `seat-${lastEvent.seat}`, faceDown: true };
      const taken = view.events.findLast((e) => e.type === "take" && e.value === tile);
      return taken && taken.seat !== view.me ? { anchor: `seat-${taken.seat}`, faceDown: true } : null;
    },
    extra: [...draws, ...dealt],
  };
}
