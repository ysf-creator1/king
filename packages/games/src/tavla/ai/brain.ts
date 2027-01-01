/** Paketteki ağırlıkları açar (ilk gerektiğinde, bir kez). Platformdan bağımsız: `atob` yok. */
import { Judge, Net, weightCount } from "./net.js";
import { HIDDEN, RACE_HIDDEN, RANGE, WEIGHTS } from "./weights.js";

const CODE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Her ağırlık iki harf: 12 bit, −RANGE…RANGE. */
function unpack(text: string): Float32Array {
  const value = new Map([...CODE].map((c, i) => [c, i]));
  const w = new Float32Array(text.length / 2);
  for (let i = 0; i < w.length; i++) w[i] = ((value.get(text[2 * i]!)! * 64 + value.get(text[2 * i + 1]!)!) / 2047 - 1) * RANGE;
  return w;
}

let ready: Judge | null = null;

export function judge(): Judge {
  if (ready) return ready;
  const w = unpack(WEIGHTS);
  const cut = weightCount(HIDDEN);
  return (ready = new Judge(new Net(w.subarray(0, cut), HIDDEN), new Net(w.subarray(cut), RACE_HIDDEN)));
}
