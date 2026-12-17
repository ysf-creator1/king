import { syncRack, type Slots } from "@king/games";
import { useEffect, useState } from "react";

interface RackState {
  readonly key: string;
  readonly slots: Slots;
}

/** Oyuncunun dizdiği ıstaka, masadan ayrılıp dönünce de durur (yalnız bellekte). */
let remembered: RackState | null = null;

function start(key: string, hand: readonly number[], arrange: () => Slots): RackState {
  if (remembered?.key === key) {
    const slots = syncRack(remembered.slots, hand);
    const kept = hand.filter((t) => remembered!.slots.includes(t)).length;
    if (kept >= hand.length - 2) return { key, slots };
  }
  return { key, slots: arrange() };
}

/** Istakanın yuvaları: el değişince düzen korunur, yeni elde (`key`) baştan dizilir. */
export function useRack(key: string, hand: readonly number[], arrange: () => Slots): readonly [Slots, (slots: Slots) => void] {
  const [state, setState] = useState(() => start(key, hand, arrange));
  let current = state;
  if (state.key !== key) current = { key, slots: arrange() };
  else {
    const slots = syncRack(state.slots, hand);
    if (slots.length !== state.slots.length || slots.some((t, i) => t !== state.slots[i])) current = { key, slots };
  }
  if (current !== state) setState(current);
  useEffect(() => {
    remembered = current;
  });
  return [current.slots, (slots) => setState({ key, slots })];
}
