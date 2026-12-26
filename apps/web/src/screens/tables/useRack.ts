import { reflowRack, syncRack, type Slots } from "@king/games";
import { useEffect, useState } from "react";
import { useCardBoost } from "../../game/cardScale";
import { useLandscape } from "../../game/useLandscape";

interface RackState {
  readonly key: string;
  readonly cols: number;
  readonly slots: Slots;
}

/** Oyuncunun dizdiği ıstaka: masadan ayrılıp dönünce, uygulama kapanıp açılınca da durur (`king.rack`). */
const RACK_KEY = "king.rack";

function load(): RackState | null {
  try {
    const raw = JSON.parse(localStorage.getItem(RACK_KEY) ?? "null") as unknown;
    if (typeof raw !== "object" || raw === null) return null;
    const { key, cols, slots } = raw as Record<string, unknown>;
    if (typeof key !== "string" || typeof cols !== "number" || !Array.isArray(slots) || !slots.every((t) => t === null || typeof t === "number")) return null;
    return { key, cols, slots: slots as Slots };
  } catch {
    return null;
  }
}

let remembered: RackState | null = typeof localStorage === "undefined" ? null : load();

function remember(state: RackState): void {
  if (remembered === state) return;
  remembered = state;
  try {
    localStorage.setItem(RACK_KEY, JSON.stringify(state));
  } catch {
    // Depolama doluysa ya da kapalıysa düzen yalnız bellekte kalır.
  }
}

function start(key: string, hand: readonly number[], arrange: () => Slots, rows: number, cols: number): RackState {
  if (remembered?.key === key) {
    const slots = syncRack(remembered.cols === cols ? remembered.slots : reflowRack(remembered.slots, remembered.cols, rows, cols), hand);
    const kept = hand.filter((t) => remembered!.slots.includes(t)).length;
    if (kept >= hand.length - 2) return { key, cols, slots };
  }
  return { key, cols, slots: arrange() };
}

/**
 * Istakanın yuvaları: el değişince düzen korunur, yeni elde (`key`) baştan dizilir. Istakanın biçimi
 * değişince (telefon döndü: `rows` × `cols`) dizilen gruplar yeni biçime taşınır.
 */
export function useRack(key: string, hand: readonly number[], arrange: () => Slots, rows: number, cols: number): readonly [Slots, (slots: Slots) => void] {
  const [state, setState] = useState(() => start(key, hand, arrange, rows, cols));
  let current = state;
  if (state.key !== key) current = { key, cols, slots: arrange() };
  else {
    const base = state.cols === cols ? state.slots : reflowRack(state.slots, state.cols, rows, cols);
    const slots = syncRack(base, hand);
    if (state.cols !== cols || slots.length !== state.slots.length || slots.some((t, i) => t !== state.slots[i])) current = { key, cols, slots };
  }
  if (current !== state) setState(current);
  useEffect(() => {
    remember(current);
  });
  return [current.slots, (slots) => setState({ key, cols, slots })];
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
