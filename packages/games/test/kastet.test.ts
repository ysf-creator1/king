import { createRandom } from "@king/engine";
import { describe, expect, it } from "vitest";
import { LEVELS, defaultRules } from "../src/core";
import { arrangeKastet, kastetMeld, kastetPenalty, placeKastet } from "../src/kastet/arrange";
import { kastetGame, type KastetState } from "../src/kastet/game";
import { KASTET_FIELDS, KASTET_FULL, kastetProblem, type KastetRules } from "../src/kastet/view";
import { solve } from "../src/tiles/solver";
import { FAKE, KINDS, TILE_COUNT, kindFrom } from "../src/tiles/tiles";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<KastetRules>(KASTET_FIELDS);
/** "r5" kırmızı 5, "r5'" eşi. */
const T = (name: string) => kindFrom("ylbr".indexOf(name[0]!), Number(name.slice(1).replace("'", ""))) + (name.endsWith("'") ? KINDS : 0);
const tiles = (text: string) => text.split(" ").map(T);
const OKEY = kindFrom(2, 9); // siyah 9 okey
const game = (over: Partial<KastetState>, rules: Partial<KastetRules> = {}, players = 2): KastetState => ({ ...kastetGame.create({ ...RULES, ...rules }, players, 3), okey: OKEY, turn: 0, ...over });

describe("kastet yerleştirici", () => {
  it("4'lü seriyi bölüp araya taş sokar", () => {
    // Yerde kırmızı 1-6; elde ikinci kırmızı 3 ve 4: 1-2-3-4 ve 3-4-5-6 olur.
    const out = arrangeKastet(tiles("r1 r2 r3 r4 r5 r6"), tiles("r3' r4'"), OKEY)!;
    expect(out.used).toHaveLength(2);
    expect(out.groups).toHaveLength(2);
    expect(out.groups.every((g) => kastetMeld(g, OKEY))).toBe(true);
  });

  it("gruptan taş alıp seri kurar", () => {
    const out = placeKastet([tiles("y5 l5 b5 r5")], tiles("r6 r7"), OKEY)!;
    expect(out).toHaveLength(2);
    expect(out[1]!.sort((a, b) => a - b)).toEqual(tiles("r5 r6 r7"));
  });

  it("yerdeki okey yer değiştirip kullanılır; 12-13-1 olmaz", () => {
    const wild = OKEY;
    const out = arrangeKastet([...tiles("r5 r6"), wild], tiles("r7 y2 l2"), OKEY)!;
    expect(out.used).toHaveLength(3);
    expect(arrangeKastet([], tiles("r12 r13 r1"), OKEY)!.used).toEqual([]);
  });

  it("rastgele ellerde sonuç geçerli, taşlar tam ve basit çözücüden az değil", () => {
    const random = createRandom(11);
    for (let k = 0; k < 80; k++) {
      const all = Array.from({ length: TILE_COUNT }, (_, i) => i).sort(() => random() - 0.5);
      const okey = Math.floor(random() * 52);
      const hand = all.splice(0, 14);
      // Çözücü tek seferde en çok 30 taş alır: yer iki parçadan kurulur.
      const table = [all.splice(0, 25), all.splice(0, 25)].flatMap((part) => solve(part, okey, "tiles", false).melds.map((m) => [...m.tiles]));
      const out = arrangeKastet(table.flat(), hand, okey)!;
      expect(out.groups.every((g) => kastetMeld(g, okey) !== null)).toBe(true);
      expect(out.groups.flat().sort((a, b) => a - b)).toEqual([...table.flat(), ...out.used].sort((a, b) => a - b));
      expect(out.used.length).toBeGreaterThanOrEqual(solve(hand, okey, "tiles", false).melds.flatMap((m) => m.tiles).length);
    }
  }, 20_000);
});

describe("kastet kuralları", () => {
  it("her oyuncuya 14 taş; hamle ya yere koymak ya çekmek", () => {
    const s = kastetGame.create(RULES, 4, 5);
    expect(s.hands.map((h) => h.length)).toEqual([14, 14, 14, 14]);
    expect(s.pile).toHaveLength(106 - 1 - 56);
    const drawn = kastetGame.apply(s, s.turn, { type: "draw" });
    expect(drawn.turn).toBe((s.turn + 1) % 4);
    expect(drawn.hands[s.turn]).toHaveLength(15);
    expect(() => kastetGame.apply(s, s.turn, { type: "pass" })).toThrow();
  });

  it("yer ortaktır: yeniden dizilebilir ama taş eksilemez, elden en az bir taş iner", () => {
    const table = [{ id: 1, tiles: tiles("y5 l5 b5 r5") }];
    const s = game({ hands: [tiles("r6 r7 y1"), tiles("y2")], table });
    const next = kastetGame.apply(s, 0, { type: "lay", groups: [tiles("y5 l5 b5"), tiles("r5 r6 r7")] });
    expect(next.table.map((g) => g.id)).toEqual([1, s.nextId]);
    expect(next.hands[0]).toEqual(tiles("y1"));
    expect(next.laid).toEqual({ seat: 0, tiles: tiles("r6 r7") });
    const problem = (groups: number[][]) => kastetProblem(table, s.hands[0]!, groups, OKEY);
    expect(problem([tiles("y5 l5 b5 r5")])).toBe("none");
    expect(problem([tiles("r5 r6 r7")])).toBe("missing");
    expect(problem([tiles("y5 l5"), tiles("b5 r5 r6")])).toBe("meld");
    expect(problem([tiles("y5 l5 b5"), tiles("r5 r6 r7"), tiles("y2")])).toBe("missing");
  });

  it("22 taşta ya da deste bitince çekilmez, pas geçilir; herkes pas geçerse el biter", () => {
    const full = game({ hands: [Array.from({ length: KASTET_FULL }, (_, i) => i), [60]] });
    expect(() => kastetGame.apply(full, 0, { type: "draw" })).toThrow();
    expect(kastetGame.apply(full, 0, { type: "pass" }).turn).toBe(1);
    const empty = game({ hands: [tiles("r5 r8"), tiles("y2")], pile: [] });
    const end = kastetGame.apply(kastetGame.apply(empty, 0, { type: "pass" }), 1, { type: "pass" });
    expect(end.result).toMatchObject({ deltas: [13, 2], winner: null, notes: [{ code: "blocked" }] });
  });

  it("bitiren −50, öbürleri elindeki sayılar; okey ve sahte okey okeyin sayısı kadar", () => {
    const s = game({ hands: [tiles("r5 r6 r7"), [OKEY, FAKE, T("y4")]] });
    const end = kastetGame.apply(s, 0, { type: "lay", groups: [tiles("r5 r6 r7")] });
    expect(end.result).toMatchObject({ deltas: [-50, 22], winner: 0 });
    expect(kastetPenalty([OKEY], OKEY)).toBe(9);
  });

  it("eşli oyunda karşılıklı puanlar toplanır; tek oyunda herkes kendi adına", () => {
    const over = { hands: [tiles("r5 r6 r7"), tiles("y1"), tiles("r13 y13 l13 b13 r12"), tiles("y2")], round: 0 };
    const move = { type: "lay", groups: [tiles("r5 r6 r7")] } as const;
    // 0 ve 2: −50 + 64 = 14; 1 ve 3: 1 + 2 = 3.
    expect(kastetGame.apply(game(over, { mode: "partners", rounds: 1 }, 4), 0, move).winners).toEqual([1, 3]);
    expect(kastetGame.apply(game(over, { mode: "solo", rounds: 1 }, 4), 0, move).winners).toEqual([0]);
    expect(kastetGame.partnered!({ ...RULES, mode: "partners" }, 3)).toBe(false);
  });
});

describe("kastet oyunu", () => {
  it("botlarla biter, taş kaybolmaz", () => {
    for (const players of kastetGame.seats)
      for (const level of LEVELS)
        for (let seed = 1; seed <= 2; seed++) {
          const { view } = playOut(kastetGame, {
            rules: { mode: seed % 2 ? "solo" : "partners", rounds: 2 }, players, seed, levels: [level],
            check: (s: KastetState) => expect(new Set([s.indicator, ...s.hands.flat(), ...s.pile, ...s.table.flatMap((g) => g.tiles)]).size).toBe(TILE_COUNT),
          });
          expect(view.winners!.length).toBeGreaterThan(0);
        }
  }, 60_000);

  it("görüş başkasının elini ve desteyi taşımaz", () => {
    expectNoLeak(kastetGame, kastetGame.create(RULES, 3, 7), (copy, seat) => {
      copy.rng ^= 0xffff;
      copy.pile.reverse();
      const other = (seat + 1) % 3;
      [copy.hands[other][0], copy.pile[0]] = [copy.pile[0], copy.hands[other][0]];
    });
  });

  it("bozuk hamle okunmaz", () => {
    expect(kastetGame.parseMove({ type: "lay", groups: [[1, 2, 3]] })).toEqual({ type: "lay", groups: [[1, 2, 3]] });
    for (const bad of [null, {}, { type: "lay" }, { type: "lay", groups: [[1, 200, 3]] }, { type: "lay", groups: [1] }]) expect(kastetGame.parseMove(bad)).toBeNull();
  });
});
