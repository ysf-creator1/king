import { GAME_MODULES, defaultRules, kindFrom } from "@king/games";
import type { FinishingTable } from "./finishing";

/** 101 masaları: oyuncu notlarındaki iki durum (sınama ve vitrin ortak kullanır). */
const run = (color: number, from: number, n: number, copy = 0) => Array.from({ length: n }, (_, i) => kindFrom(color, from + i) + copy * 53);

function table(hand: readonly number[], melds: readonly { type: "run" | "set" | "pair"; seat: number; tiles: number[]; faces?: number[] }[], opened: readonly (string | null)[], others: readonly number[]): FinishingTable {
  const module = GAME_MODULES.yuzBir;
  const indicator = kindFrom(3, 3);
  const used = [...hand, indicator, ...melds.flatMap((m) => m.tiles)];
  const spare = Array.from({ length: 106 }, (_, i) => (i * 37) % 106).filter((x) => !used.includes(x));
  const state = {
    ...module.create(defaultRules(module.fields as never), 4, 1),
    turn: 0,
    step: "play",
    indicator,
    table: melds.map((m, id) => ({ faces: m.tiles, ...m, id })),
    nextMeld: melds.length,
    opened,
    hands: [hand, ...others.map((n) => spare.splice(0, n))],
    pile: spare.splice(0, 9),
  };
  return { game: "yuzBir", players: 4, state, settings: { cardSize: "large" } };
}

/** Okey (kırmızı 4) ile sarı 11 yan yana, yerde sarı 7-8-9; kırmızı 2 atılınca el biter. */
export const OKEY = kindFrom(3, 4);
export const CHAIN = table(
  [kindFrom(3, 2), OKEY, kindFrom(0, 11)],
  [
    { type: "run", seat: 2, tiles: run(2, 8, 3) },
    { type: "run", seat: 1, tiles: run(0, 7, 3) },
    { type: "run", seat: 1, tiles: run(1, 5, 4) },
  ],
  ["melds", "melds", "melds", null],
  [7, 5, 21],
);
/** Istaka: ortada kırmızı 2, yanında boşluk, sonra okey ile sarı 11. */
export const CHAIN_RACK = { key: "yuzBir-0", cols: 10, slots: Array.from({ length: 30 }, (_, i) => ({ 11: kindFrom(3, 2), 14: OKEY, 15: kindFrom(0, 11) })[i] ?? null) };

/** Yerde sarı 5-6-7, elde iki uca uyan dört taş (3, 4, 8, 9): bir turda en çok üçü işlenir. */
export const LIMIT = table([...run(0, 3, 2), ...run(0, 8, 2), kindFrom(3, 1)], [{ type: "run", seat: 1, tiles: run(0, 5, 3) }], ["melds", "melds", null, null], [7, 21, 21]);

/** Beş seri ve beş çift yan yana: çiftler tek sütunla iki sütun arasında kalır. */
export const TIGHT = table(
  [...run(0, 5, 2), ...run(1, 9, 3), ...run(2, 12, 2), ...run(3, 7, 3), kindFrom(1, 7), kindFrom(1, 7) + 53, kindFrom(3, 12)],
  [
    { type: "set", seat: 3, tiles: [0, 1, 2, 3].map((c) => kindFrom(c, 9)) },
    { type: "run", seat: 3, tiles: run(0, 7, 5, 1) },
    { type: "run", seat: 3, tiles: run(3, 4, 3, 1) },
    { type: "run", seat: 3, tiles: run(3, 11, 3, 1) },
    { type: "set", seat: 3, tiles: [0, 1, 3].map((c) => kindFrom(c, 1)) },
    { type: "run", seat: 3, tiles: run(2, 2, 3) },
    ...([[2, 8], [3, 10], [0, 12], [1, 4], [0, 2]] as const).map(([c, n]) => ({ type: "pair" as const, seat: 1, tiles: [kindFrom(c, n), kindFrom(c, n) + 53], faces: [kindFrom(c, n), kindFrom(c, n)] })),
  ],
  [null, "pairs", null, "melds"],
  [9, 21, 2],
);

/** Okeyler (kırmızı 4) rakiplerin elinde kalır: biri perle, biri çiftle açmış. Son taş atılınca el biter. */
export const OKEY_LEFT = withHands([kindFrom(3, 1)], [[OKEY, kindFrom(0, 2)], [OKEY + 53, kindFrom(1, 3)]], 9);
/** Ortada taş kalmadı, okey bende: taş atınca el biten olmadan kapanır. */
export const OKEY_MINE = withHands([kindFrom(3, 1), OKEY], [[kindFrom(0, 2)], [kindFrom(1, 3)]], 0);

function withHands(hand: number[], [first, second]: readonly [number[], number[]], pile: number): FinishingTable {
  const held = [...hand, ...first, ...second];
  const base = table(hand, [{ type: "run", seat: 1, tiles: run(2, 8, 3) }], ["melds", "melds", "pairs", null], [0, 0, 0]);
  const spare = Array.from({ length: 106 }, (_, i) => (i * 37) % 106).filter((x) => !held.includes(x) && x !== kindFrom(3, 3) && !run(2, 8, 3).includes(x));
  return { ...base, state: { ...(base.state as object), hands: [hand, first, second, spare.splice(0, 21)], pile: spare.splice(0, pile) } };
}
