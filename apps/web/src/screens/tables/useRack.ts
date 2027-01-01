import { reflowRack, syncRack, type Slots } from "@king/games";
import { useEffect, useState } from "react";
import { useCardBoost } from "../../game/cardScale";
import { useLandscape } from "../../game/useLandscape";

/** Son basılan dizme düğmesi: "Seri diz" ya da "Çift diz". */
export type RackMode = "melds" | "pairs";

interface RackState {
  readonly key: string;
  readonly cols: number;
  readonly slots: Slots;
  /** Bu elde henüz düğmeye basılmadıysa yok. */
  readonly mode?: RackMode | undefined;
  /** Her taşın ıstakadaki son yuvası: yere inip geri alınan taş yerine döner. Saklanmaz. */
  readonly homes?: ReadonlyMap<number, number> | undefined;
}

/** Oyuncunun dizdiği ıstaka: masadan ayrılıp dönünce, uygulama kapanıp açılınca da durur (`king.rack`). */
const RACK_KEY = "king.rack";

function load(): RackState | null {
  try {
    const raw = JSON.parse(localStorage.getItem(RACK_KEY) ?? "null") as unknown;
    if (typeof raw !== "object" || raw === null) return null;
    const { key, cols, slots, mode } = raw as Record<string, unknown>;
    if (typeof key !== "string" || typeof cols !== "number" || !Array.isArray(slots) || !slots.every((t) => t === null || typeof t === "number")) return null;
    return { key, cols, slots: slots as Slots, mode: mode === "melds" || mode === "pairs" ? mode : undefined };
  } catch {
    return null;
  }
}

let remembered: RackState | null = typeof localStorage === "undefined" ? null : load();

function remember(state: RackState): void {
  if (remembered === state) return;
  remembered = state;
  try {
    localStorage.setItem(RACK_KEY, JSON.stringify({ ...state, homes: undefined }));
  } catch {
    // Depolama doluysa ya da kapalıysa düzen yalnız bellekte kalır.
  }
}

function start(key: string, hand: readonly number[], arrange: () => Slots, rows: number, cols: number): RackState {
  if (remembered?.key === key) {
    const slots = syncRack(remembered.cols === cols ? remembered.slots : reflowRack(remembered.slots, remembered.cols, rows, cols), hand);
    const kept = hand.filter((t) => remembered!.slots.includes(t)).length;
    if (kept >= hand.length - 2) return { key, cols, slots, mode: remembered.mode };
  }
  return { key, cols, slots: arrange() };
}

const homesOf = (slots: Slots, before?: ReadonlyMap<number, number>): ReadonlyMap<number, number> => {
  const homes = new Map(before);
  slots.forEach((tile, at) => tile !== null && homes.set(tile, at));
  return homes;
};

/** El değişti: geri gelen taş son yuvasına (boşsa), yeni taş son boş yuvaya. */
function syncHome(slots: Slots, hand: readonly number[], homes: ReadonlyMap<number, number> | undefined): (number | null)[] {
  const next = syncRack(slots, hand.filter((t) => slots.includes(t)));
  for (const tile of hand) {
    const at = homes?.get(tile);
    if (at !== undefined && next[at] === null && !next.includes(tile)) next[at] = tile;
  }
  return syncRack(next, hand);
}

/**
 * Istakanın yuvaları: el değişince düzen korunur, yeni elde (`key`) baştan dizilir. Istakanın biçimi
 * değişince (telefon döndü: `rows` × `cols`) dizilen gruplar yeni biçime taşınır. Üçüncü değer son basılan
 * dizme düğmesidir; `setSlots`'a verilmezse (taş elle taşındı) öncekiyle kalır.
 */
export function useRack(key: string, hand: readonly number[], arrange: () => Slots, rows: number, cols: number): readonly [Slots, (slots: Slots, mode?: RackMode) => void, RackMode | null] {
  const [state, setState] = useState(() => start(key, hand, arrange, rows, cols));
  let current = state;
  if (state.key !== key) current = { key, cols, slots: arrange() };
  else {
    const base = state.cols === cols ? state.slots : reflowRack(state.slots, state.cols, rows, cols);
    const homes = state.cols === cols ? homesOf(state.slots, state.homes) : undefined;
    const slots = syncHome(base, hand, homes);
    if (state.cols !== cols || slots.length !== state.slots.length || slots.some((t, i) => t !== state.slots[i])) current = { key, cols, slots, mode: state.mode, homes };
  }
  if (current !== state) setState(current);
  useEffect(() => {
    remember(current);
  });
  return [current.slots, (slots, mode = current.mode) => setState({ key, cols, slots, mode, homes: current.homes }), current.mode ?? null];
}

/**
 * Istakanın satır ve sütunu. Yatayda 2×15; dikeyde normalde `normal`, büyük kart ayarında `large`
 * (Okey/Perişan 2×10 → 3×8; 101 hep 3×10: per alanı daralmasın diye satır eklenmez, taşlara boşluk kalsın diye sütun azalmaz).
 */
export function useRackShape(normal: readonly [number, number], large: readonly [number, number]): readonly [number, number] {
  const landscape = useLandscape();
  const big = useCardBoost() > 1;
  if (landscape) return [2, 15];
  return big ? large : normal;
}
