import type { Page } from "@playwright/test";
import { createRandom } from "@king/engine";
import { GAME_MODULES, defaultRules, dominoPlays, kindFrom, perisanFinishingTiles, type DominoView, type KastetMove, type KastetView, type ModuleId, type PerisanView } from "@king/games";

/** Eli ya da oyunu bitirmeye bir hamle kalmış masalar (vitrin ve sınama ortak kullanır). */
export interface FinishingTable {
  readonly game: ModuleId;
  readonly state: unknown;
  readonly players: number;
  /** Masa açılınca dokunulacak düğmeler. */
  readonly taps?: readonly RegExp[];
  readonly settings?: Readonly<Record<string, unknown>>;
}

const run = (color: number, from: number, n: number) => Array.from({ length: n }, (_, i) => kindFrom(color, from + i));
const spareWithout = (used: readonly number[]) => Array.from({ length: 106 }, (_, i) => (i * 37) % 106).filter((x) => !used.includes(x));
const fresh = (id: ModuleId, players: number, seed = 1): Record<string, unknown> => {
  const module = GAME_MODULES[id];
  return (module.create as unknown as (rules: unknown, players: number, seed: number) => Record<string, unknown>)(defaultRules(module.fields as never), players, seed);
};
/** Bilgisayarlar oynarken sıra bende (0. koltuk) ve `ready` olan ilk an. */
function search(id: ModuleId, players: number, ready: (view: never) => boolean): FinishingTable {
  const module = GAME_MODULES[id] as unknown as {
    apply(state: unknown, seat: number, move: unknown): unknown;
    acting(state: unknown): readonly number[];
    phase(state: unknown): string;
    viewFor(state: unknown, seat: number): never;
    decide(view: never, level: string, random: () => number): unknown;
  };
  for (let seed = 1; seed < 60; seed++) {
    const random = createRandom(seed);
    let state: unknown = fresh(id, players, seed);
    for (let i = 0; i < 400 && module.phase(state) === "play"; i++) {
      const seat = module.acting(state)[0]!;
      const view = module.viewFor(state, seat);
      if (seat === 0 && ready(view)) return { game: id, players, state };
      state = module.apply(state, seat, module.decide(view, "medium", random));
    }
  }
  throw new Error(`Uygun el bulunamadı: ${id}`);
}
/** Hane → pul sayısı; kalanlar toplanmış. */
const side = (points: Record<number, number>) => {
  const out = Array.from({ length: 26 }, (_, i) => points[i] ?? 0);
  out[0] = 15 - out.slice(1).reduce((a, b) => a + b, 0);
  return out;
};

function okey(): FinishingTable {
  const indicator = kindFrom(3, 1) + 53;
  const hand = [...run(0, 1, 5), ...run(1, 3, 5), ...run(2, 6, 4), kindFrom(3, 13)];
  const spare = spareWithout([...hand, indicator]);
  return { game: "okey", players: 4, state: { ...fresh("okey", 4), turn: 0, step: "discard", indicator, hands: [hand, spare.slice(0, 14), spare.slice(14, 28), spare.slice(28, 42)], pile: spare.slice(42, 80) } };
}

function yuzBir(): FinishingTable {
  const indicator = kindFrom(1, 5);
  const melds = [run(0, 5, 4), run(2, 9, 4), run(3, 2, 3)];
  const hand = [kindFrom(2, 2)];
  const spare = spareWithout([...hand, ...melds.flat(), indicator]);
  const table = melds.map((tiles, i) => ({ id: i + 1, seat: i % 2, type: "run", tiles, faces: tiles }));
  return { game: "yuzBir", players: 4, state: { ...fresh("yuzBir", 4), turn: 0, step: "play", indicator, table, nextMeld: 4, opened: ["melds", "melds", null, null], hands: [hand, spare.slice(0, 9), spare.slice(9, 30), spare.slice(30, 51)], pile: spare.slice(51) } };
}

const tavla = (patch: Record<string, unknown>) => ({ ...fresh("tavla", 2), turn: 0, opening: null, dice: [], ...patch });

/** Karşısı `loser` yetişemez: son hamle yapıldı, soru soruluyor. */
const settled = (loser: number, kind: "won" | "mars"): FinishingTable => {
  const sides = [side({ 1: 3, 2: 1 }), side({ 1: 3, 2: 1 })];
  sides[loser] = kind === "mars" ? side({ 12: 3, 10: 4, 8: 3, 6: 5 }) : side({ 6: 4, 5: 4, 4: 3, 3: 2 });
  return { game: "tavla", players: 2, state: tavla({ turn: loser, step: "roll", sides, ending: { seat: loser, kind, points: kind === "mars" ? 2 : 1, answer: null } }), settings: { speed: "slow" } };
};

/** İkimiz de topluyoruz, ben öndeyim ve zar atacağım: pes etme açık. */
const lateTavla = (patch: Record<string, unknown> = {}): FinishingTable => ({
  game: "tavla",
  players: 2,
  state: tavla({ step: "roll", sides: [side({ 1: 2, 2: 2, 4: 1 }), side({ 2: 2, 4: 3, 5: 3, 6: 4 })], scores: [2, 1], ...patch }),
});

/** Kırık pulum var, rakibin evinde tek kapı açık: sıradaki zar giremiyor (`rng` öyle seçilir). */
function stuck(): FinishingTable {
  const { apply } = GAME_MODULES.tavla as unknown as { apply(state: unknown, seat: number, move: unknown): { events: readonly { type: string }[] } };
  const sides = [side({ 25: 1, 6: 5, 8: 3, 13: 5, 5: 1 }), side({ 1: 2, 2: 2, 3: 3, 4: 2, 5: 3, 12: 3 })];
  for (let rng = 1; rng < 200; rng++) {
    const state = tavla({ step: "roll", sides, rng });
    if (apply(state, 0, { type: "roll" }).events.at(-1)?.type === "noMoveBar") return { game: "tavla", players: 2, state, taps: [/^Zar at$/], settings: { speed: "slow" } };
  }
  throw new Error("Giremeyen zar bulunamadı");
}

const domino = search("domino", 4, (view: DominoView) => view.hand.length === 1 && dominoPlays(view.hand, view.chain, view.opener).length === 1);
/** Zincirin ucu açık puan tablosunun durduğu köşede: taş seçilince çıkan "buraya koy" işareti oraya düşer. */
export const DOMINO_CORNER = search("domino", 4, (view: DominoView) => view.chain.length === 13 && view.hand.length > 1 && dominoPlays(view.hand, view.chain, view.opener).length > 0);
/** İpucu son taşları yere dizer, onay kalır. */
const kastet = search("kastet", 4, (view: KastetView) => {
  const move = view.hand.length < 8 ? (GAME_MODULES.kastet.decide(view, "hard", () => 0.5) as KastetMove) : null;
  return move?.type === "lay" && view.hand.every((tile) => move.groups.flat().includes(tile));
});

/** Yer dolmak üzere: ipucunun indireceği per taşları küçültür. */
export const KASTET_FILLING = search("kastet", 4, (view: KastetView) => {
  const move = view.table.flatMap((g) => g.tiles).length >= 34 ? (GAME_MODULES.kastet.decide(view, "hard", () => 0.5) as KastetMove) : null;
  return move?.type === "lay" && move.groups.length > view.table.length;
});

export const FINISHING = {
  "Okey": okey(),
  "101": yuzBir(),
  "Perişan": search("perisan", 4, (view: PerisanView) => view.step === "discard" && perisanFinishingTiles(view).length > 0),
  "Domino": domino,
  "Kastet": { ...kastet, taps: [/^İpucu$/] },
  "Tavla havadan": { game: "tavla", players: 2, state: tavla({ step: "move", dice: [3, 3] }), taps: [/^13\. hane/, /^10\. hane/, /^13\. hane/], settings: { tavlaMoves: "air", tavlaConfirm: true } },
  "Tavla geri al": { game: "tavla", players: 2, state: tavla({ step: "move", dice: [5, 2] }), taps: [/^13\. hane/, /^13\. hane/], settings: { tavlaConfirm: true } },
  "Tavla giremedin": stuck(),
  "Tavla soru mars": settled(0, "mars"),
  "Tavla soru yenilgi": settled(0, "won"),
  "Tavla kesin mars": settled(1, "mars"),
  "Tavla kesin zafer": settled(1, "won"),
  "Tavla pes düğmesi": lateTavla(),
  "Tavla pes paneli": { ...lateTavla(), taps: [/^Pes et$/] },
  "Tavla pes sorusu": lateTavla({ turn: 1, resign: { seat: 0, by: 1, kind: "won", points: 1, answer: null } }),
  "Tavla pes bekleme": { ...lateTavla({ resign: { seat: 1, by: 0, kind: "won", points: 1, answer: null } }), settings: { speed: "slow" } },
  "Tavla pes zaferi": { ...lateTavla(), taps: [/^Pes et$/, /pes etsin/] },
  "Turnuva pes": { ...lateTavla({ cube: { value: 2, owner: 0, offer: null, crawford: false }, rules: { matchTo: 7, crawford: true, backgammon: true } }), game: "turnuvaTavla" },
} satisfies Record<string, FinishingTable>;

/** Masayı kayıtlı oyun olarak koyar: ana ekrandan "Devam et" ile açılır. */
export async function saveTable(page: Page, { game, state, players, settings }: FinishingTable): Promise<void> {
  const text = JSON.stringify({ game, state, players, level: "easy", cast: ["hasmet", "gul", "sabri"].slice(0, players - 1), savedAt: Date.now() });
  await page.addInitScript(
    ([key, value, extra]) => {
      localStorage.setItem("king.unfinishedWiped", "1");
      if (extra) localStorage.setItem("king.settings", JSON.stringify({ ...JSON.parse(localStorage.getItem("king.settings") ?? "{}"), ...JSON.parse(extra) }));
      if (sessionStorage.getItem("saved")) return;
      localStorage.setItem(key!, value!);
      sessionStorage.setItem("saved", "1");
    },
    [`king.games.${game}.table`, text, settings ? JSON.stringify(settings) : ""] as const,
  );
}
