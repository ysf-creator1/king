import { reflowRack, syncRack, type Slots } from "@king/games";
import { useEffect, useState } from "react";

interface RackState {
  readonly key: string;
  readonly cols: number;
  readonly slots: Slots;
}

/** Oyuncunun dizdiği ıstaka, masadan ayrılıp dönünce de durur (yalnız bellekte). */
let remembered: RackState | null = null;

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
    remembered = current;
  });
  return [current.slots, (slots) => setState({ key, cols, slots })];
}
