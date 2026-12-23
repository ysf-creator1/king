import { describe, expect, it } from "vitest";
import { LEVELS, defaultRules } from "../src/core";
import { dominoGame, type DominoState } from "../src/domino/game";
import { DOMINO_FIELDS, DOMINO_SET, dominoTile as T, dominoPlays, isDouble, pipSum, type DominoRules } from "../src/domino/view";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<DominoRules>(DOMINO_FIELDS);
const game = (over: Partial<DominoState>, rules: Partial<DominoRules> = {}, players = 2): DominoState => ({
  ...dominoGame.create({ ...RULES, ...rules }, players, 3), opener: null, turn: 0, ...over,
});
const placed = (a: number, b: number, seat = 0) => ({ tile: T(a, b), a, b, seat });

describe("domino taşları", () => {
  it("28 farklı taş, 7 çift, toplam 168 benek", () => {
    expect(new Set(DOMINO_SET).size).toBe(28);
    expect(DOMINO_SET.filter(isDouble)).toHaveLength(7);
    expect(pipSum(DOMINO_SET)).toBe(168);
  });
});

describe("domino kuralları", () => {
  it("ilk elde en büyük çift açar ve o taş oynanmak zorunda", () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = dominoGame.create(RULES, 4, seed);
      expect(s.opener).toBe(T(6, 6)); // 4 kişide bütün taşlar dağıtılır
      const other = s.hands[s.turn]!.find((t) => t !== s.opener)!;
      expect(() => dominoGame.apply(s, s.turn, { type: "play", tile: other, end: "right" })).toThrow();
      expect(dominoGame.apply(s, s.turn, { type: "play", tile: T(6, 6), end: "right" }).chain).toHaveLength(1);
    }
  });

  it("taş iki uca da eklenir ve çevrilir", () => {
    let s = game({ hands: [[T(2, 5), T(0, 1), T(3, 3)], [T(1, 1)]], chain: [placed(5, 1)] });
    s = dominoGame.apply(s, 0, { type: "play", tile: T(2, 5), end: "left" });
    expect(s.chain.map((c) => [c.a, c.b])).toEqual([[2, 5], [5, 1]]);
    expect(s.start).toBe(1);
    const right = dominoGame.apply({ ...s, turn: 0 }, 0, { type: "play", tile: T(0, 1), end: "right" });
    expect(right.chain.at(-1)).toMatchObject({ a: 1, b: 0 });
    expect(() => dominoGame.apply({ ...s, turn: 0 }, 0, { type: "play", tile: T(3, 3), end: "right" })).toThrow();
  });

  it("çekmeli: taşı olmayan çeker, oynayabilen çekemez; deste bitince pas", () => {
    let s = game({ hands: [[T(0, 0)], [T(6, 6)]], stock: [T(1, 5)], chain: [placed(5, 5)] });
    expect(() => dominoGame.apply(s, 0, { type: "pass" })).toThrow();
    s = dominoGame.apply(s, 0, { type: "draw" });
    expect(s.turn).toBe(0);
    expect(() => dominoGame.apply(s, 0, { type: "draw" })).toThrow();
    const empty = game({ hands: [[T(0, 0)], [T(6, 6)]], stock: [], chain: [placed(5, 5)] });
    expect(() => dominoGame.apply(empty, 0, { type: "draw" })).toThrow();
    expect(dominoGame.apply(empty, 0, { type: "pass" }).lacks[0]).toEqual([5]);
  });

  it("çekmesiz: destede taş olsa da pas", () => {
    const s = game({ hands: [[T(0, 0)], [T(6, 6)]], stock: [T(1, 5)], chain: [placed(5, 5)] }, { draw: false });
    expect(() => dominoGame.apply(s, 0, { type: "draw" })).toThrow();
    expect(dominoGame.apply(s, 0, { type: "pass" }).turn).toBe(1);
  });

  it("taşını bitiren rakiplerin beneklerini alır ve sonraki eli açar", () => {
    const s = dominoGame.apply(game({ turn: 1, hands: [[T(6, 6), T(1, 2)], [T(3, 5)]], chain: [placed(5, 5)] }), 1, { type: "play", tile: T(3, 5), end: "left" });
    expect(s.result).toMatchObject({ deltas: [0, 15], winner: 1, notes: [{ code: "domino", seat: 1 }] });
    expect(dominoGame.viewFor(s, 0).shown).toEqual([[T(6, 6), T(1, 2)], []]);
    const next = dominoGame.next(s);
    expect(next.turn).toBe(1);
    expect(next.opener).toBeNull();
  });

  it("oyun kapanınca en az benek kazanır; eşitlikte puan yok", () => {
    const blocked = (a: number[], b: number[]) => {
      const s = game({ hands: [a, b], stock: [], chain: [placed(5, 5)] });
      return dominoGame.apply(dominoGame.apply(s, 0, { type: "pass" }), 1, { type: "pass" });
    };
    expect(blocked([T(0, 1)], [T(6, 6)]).result).toMatchObject({ deltas: [12, 0], winner: 0 });
    const tie = blocked([T(0, 4)], [T(1, 3)]);
    expect(tie.result).toMatchObject({ deltas: [0, 0], winner: null, notes: [{ code: "blockedTie" }] });
    expect(dominoGame.next(tie).turn).toBe((tie.starter + 1) % 2);
  });

  it("eşli: iki eş de aynı puanı alır, eşin taşı sayılmaz; 4 kişi değilse eş yok", () => {
    const over = { hands: [[T(0, 5)], [T(6, 6)], [T(4, 4)], [T(1, 1)]], stock: [], chain: [placed(5, 5)] };
    const win = { type: "play", tile: T(0, 5), end: "right" } as const;
    expect(dominoGame.apply(game(over, { partners: true }, 4), 0, win).scores).toEqual([14, 0, 14, 0]);
    expect(dominoGame.apply(game(over, { partners: false }, 4), 0, win).scores).toEqual([22, 0, 0, 0]);
    expect(dominoGame.partnered!({ ...RULES, partners: true }, 3)).toBe(false);
  });

  it("hedefe ulaşan kazanır", () => {
    for (const target of [50, 101, 151]) {
      const s = game({ hands: [[T(0, 5)], [T(6, 6)]], chain: [placed(5, 5)], scores: [target - 12, 0] }, { target });
      const end = dominoGame.apply(s, 0, { type: "play", tile: T(0, 5), end: "right" });
      expect(end.phase).toBe("over");
      expect(end.winners).toEqual([0]);
    }
  });
});

describe("domino oyunu", () => {
  it("botlarla her kişi sayısında, her seviyede ve kural çeşidinde biter; taş kaybolmaz", () => {
    for (const players of dominoGame.seats)
      for (const level of LEVELS)
        for (const draw of [true, false])
          for (let seed = 1; seed <= (level === "hard" ? 2 : 10); seed++) {
            const { view } = playOut(dominoGame, {
              rules: { ...RULES, draw, partners: seed % 2 === 0 }, players, seed, levels: [level],
              check: (s: DominoState) => expect(new Set([...s.hands.flat(), ...s.stock, ...s.chain.map((c) => c.tile)]).size).toBe(28),
            });
            expect(view.winners!.length).toBeGreaterThan(0);
          }
  }, 30_000);

  it("Zor, Kolay'ı çoğu zaman yener", () => {
    let wins = 0;
    for (let seed = 1; seed <= 24; seed++) wins += playOut(dominoGame, { rules: { ...RULES, target: 50 }, players: 2, seed, levels: ["hard", "easy"] }).view.winners![0] === 0 ? 1 : 0;
    expect(wins).toBeGreaterThanOrEqual(14);
  }, 30_000);

  it("görüş başkasının elini ve desteyi taşımaz", () => {
    const state = dominoGame.create(RULES, 3, 7);
    expectNoLeak(dominoGame, state, (copy, seat) => {
      copy.rng ^= 0xffff;
      const other = (seat + 1) % 3;
      [copy.hands[other], copy.stock] = [copy.stock, copy.hands[other]];
      [copy.hands[other][0], copy.hands[(seat + 2) % 3][0]] = [copy.hands[(seat + 2) % 3][0], copy.hands[other][0]];
    });
  });

  it("bozuk hamle okunmaz", () => {
    expect(dominoGame.parseMove({ type: "play", tile: 5, end: "left" })).toEqual({ type: "play", tile: 5, end: "left" });
    for (const bad of [null, {}, { type: "play", tile: 49, end: "left" }, { type: "play", tile: 1, end: "up" }]) expect(dominoGame.parseMove(bad)).toBeNull();
    expect(dominoPlays([T(1, 2)], [])).toHaveLength(1);
  });
});
