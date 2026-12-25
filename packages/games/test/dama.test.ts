import { describe, expect, it } from "vitest";
import { defaultRules } from "../src/core";
import { damaGame, type DamaState } from "../src/dama/game";
import { DAMA_FIELDS, DAMA_QUIET_LIMIT, applyDama, damaSteps, startDama, type DamaRules } from "../src/dama/view";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<DamaRules>(DAMA_FIELDS);
/** Kare adı: "d4" (a1 sol alt, beyazın köşesi). */
const at = (name: string) => (8 - Number(name[1])) * 8 + name.charCodeAt(0) - 97;
const board = (pieces: Record<string, number>) => {
  const b = Array.from({ length: 64 }, () => 0);
  for (const [k, v] of Object.entries(pieces)) b[at(k)] = v;
  return b;
};
const paths = (b: number[], side: 1 | -1 = 1) => damaSteps(b, side).map((s) => s.path.map((x) => String.fromCharCode(97 + (x % 8)) + (8 - (x >> 3))).join("-")).sort();
const withBoard = (pieces: Record<string, number>, over: Partial<DamaState> = {}): DamaState => ({ ...damaGame.create(RULES, 2, 1), white: 0, turn: 0, board: board(pieces), seen: [], ...over });
const move = (...names: string[]) => ({ type: "move" as const, path: names.map(at) });

describe("dama kuralları", () => {
  it("başlangıçta 16'şar taş; yalnız ön sıra ileri yürüyebilir (8 hamle)", () => {
    const b = startDama();
    expect(b.filter((p) => p === 1)).toHaveLength(16);
    expect(b.filter((p) => p === -1)).toHaveLength(16);
    expect(damaSteps(b, 1)).toHaveLength(8);
    expect(damaSteps(b, -1)).toHaveLength(8);
  });

  it("taş ileri ve yana gider, geri ve çapraz gidemez", () => {
    expect(paths(board({ d4: 1 }))).toEqual(["d4-c4", "d4-d5", "d4-e4"]);
    expect(paths(board({ d4: -1 }), -1)).toEqual(["d4-c4", "d4-d3", "d4-e4"]);
  });

  it("alış zorunlu; taş geriye alamaz", () => {
    expect(paths(board({ d4: 1, d5: -1, a1: 1 }))).toEqual(["d4-d6"]);
    expect(paths(board({ d4: 1, d3: -1 }))).toEqual(["d4-c4", "d4-d5", "d4-e4"]);
  });

  it("en çok taş alan yol zorunlu", () => {
    // d4: yukarı 1 taş; sağa e4 alıp f4'ten yukarı f5: 2 taş.
    expect(paths(board({ d4: 1, d5: -1, e4: -1, f5: -1 }))).toEqual(["d4-f4-f6"]);
  });

  it("alınan taş hemen kalkar: açtığı yoldan geçilir", () => {
    // Dama a4: b4'ü alır, c4'te durur; d4... aynı sütunda ikinci alış alınan taşın yerinden geçebilir.
    const steps = damaSteps(board({ a4: 2, c4: -1, d6: -1, b7: -1 }), 1);
    expect(Math.max(...steps.map((s) => s.taken.length))).toBe(3);
  });

  it("dama uzaktan alır, istediği boş kareye iner; iki alış arasında geri dönemez", () => {
    expect(paths(board({ a1: 2, a4: -1 }))).toEqual(["a1-a5", "a1-a6", "a1-a7", "a1-a8"]);
    // a4'ü alıp a6'daki ikinci taşa düz devam eder; a2'ye dönüş (geri) yoktur.
    expect(paths(board({ b4: 2, d4: -1, a4: -1 }))).toEqual(["b4-e4", "b4-f4", "b4-g4", "b4-h4"]);
  });

  it("son sıraya varan taş dama olur; alırken varırsa taş olarak almaya devam eder", () => {
    const b = board({ d7: 1 });
    expect(applyDama(b, { path: [at("d7"), at("d8")], taken: [] })[at("d8")]).toBe(2);
    // d6 → d8 (d7'yi alır) → f8 (e8'i yandan alır).
    expect(paths(board({ d6: 1, d7: -1, e8: -1 }))).toEqual(["d6-d8-f8"]);
  });

  it("bütün taşlar alınınca ya da rakip kıpırdayamayınca kazanılır", () => {
    const done = damaGame.apply(withBoard({ d4: 1, d5: -1 }), 0, move("d4", "d6"));
    expect(done.phase).toBe("over");
    expect(done.winners).toEqual([0]);
    expect(done.result!.notes[0]!.code).toBe("captured");
    // Siyah taş a2'de: aşağısı ve sağı kapalı (arkaları dolu, alamaz).
    const stuck = damaGame.apply(withBoard({ a3: 1, a2: -1, a1: 1, b2: 1, d2: 1 }), 0, move("d2", "c2"));
    expect(stuck.result!.notes[0]!.code).toBe("blocked");
    expect(stuck.winners).toEqual([0]);
  });

  it("teke tek kalınca (taş ya da dama) berabere; sıradaki hemen alabiliyorsa oyun sürer", () => {
    // Taş taşa ve dama taşa: sıradaki hemen alamıyor.
    const manToMan = damaGame.apply(withBoard({ c3: 1, c4: -1, h8: -1 }), 0, move("c3", "c5"));
    const kingToMan = damaGame.apply(withBoard({ c3: 2, c5: -1, h8: -1 }), 0, move("c3", "c6"));
    for (const end of [manToMan, kingToMan]) {
      expect(end.result!.notes[0]!.code).toBe("drawAlone");
      expect(end.winners).toEqual([]);
    }
    // Siyah dama h5'ten beyazı hemen alabiliyor: berabere değil, alır ve kazanır.
    const s = damaGame.apply(withBoard({ c3: 1, c4: -1, h5: -2 }), 0, move("c3", "c5"));
    expect(s.phase).toBe("play");
    const won = damaGame.apply(s, 1, move("h5", "b5"));
    expect(won.winners).toEqual([1]);
  });

  it("dama damaya kalınca berabere; kazanan yok, yarımşar puan", () => {
    const s = damaGame.apply(withBoard({ a1: 2, c4: -1, h8: -2 }), 0, move("a1", "a2"));
    expect(s.phase).toBe("play");
    const draw = damaGame.apply(withBoard({ c3: 2, c5: -1, h8: -2 }), 0, move("c3", "c6"));
    expect(draw.result!.notes[0]!.code).toBe("drawAlone");
    expect(draw.winners).toEqual([]);
    expect(draw.scores).toEqual([0.5, 0.5]);
  });

  it("alışsız uzun oyun ve üç tekrar berabere", () => {
    const quiet = damaGame.apply(withBoard({ a1: 2, b1: 2, h8: -2 }, { quiet: DAMA_QUIET_LIMIT - 1 }), 0, move("a1", "a2"));
    expect(quiet.result!.notes[0]!.code).toBe("drawQuiet");
    let s = withBoard({ a1: 2, b1: 2, h8: -2 });
    for (let i = 0; i < 3 && s.phase === "play"; i++) {
      s = damaGame.apply(s, 0, move("a1", "a2"));
      if (s.phase === "play") s = damaGame.apply(s, 1, move("h8", "h7"));
      if (s.phase === "play") s = damaGame.apply(s, 0, move("a2", "a1"));
      if (s.phase === "play") s = damaGame.apply(s, 1, move("h7", "h8"));
    }
    expect(s.result!.notes[0]!.code).toBe("drawRepeat");
  });

  it("pes eden kaybeder; çok oyunlu maçta renkler değişir, sonuç belliyse erken biter", () => {
    let s = damaGame.create({ games: 3 }, 2, 5);
    const first = s.white;
    s = damaGame.apply(s, s.turn, { type: "resign" });
    expect(s.phase).toBe("roundOver");
    s = damaGame.next(s);
    expect(s.white).toBe(1 - first);
    s = damaGame.apply({ ...s, turn: first }, first, { type: "resign" });
    expect(s.phase).toBe("over");
    expect(s.winners).toEqual([1 - first]);
  });

  it("yasak hamle reddedilir", () => {
    const s = withBoard({ d4: 1, d5: -1, a1: 1 });
    expect(() => damaGame.apply(s, 0, move("a1", "a2"))).toThrow();
    expect(() => damaGame.apply(s, 1, move("d5", "d3"))).toThrow();
  });
});

describe("dama oyunu", () => {
  it("botlarla oyun biter; taş sayısı hiç artmaz", () => {
    for (let seed = 1; seed <= 4; seed++) {
      let left = 32;
      const { view } = playOut(damaGame, {
        rules: RULES,
        players: 2,
        seed,
        levels: ["medium", "easy"],
        check: (s: DamaState) => {
          const n = s.board.filter((p) => p !== 0).length;
          expect(n).toBeLessThanOrEqual(left);
          left = n;
        },
      });
      expect(view.phase).toBe("over");
    }
  }, 20_000);

  it("Orta Kolay'ı yener", () => {
    let points = 0;
    for (let seed = 1; seed <= 6; seed++) points += playOut(damaGame, { rules: RULES, players: 2, seed, levels: ["medium", "easy"] }).view.scores[0]!;
    expect(points).toBeGreaterThanOrEqual(5);
  }, 20_000);

  it("görüş rastgelelik durumunu taşımaz", () => {
    expectNoLeak(damaGame, damaGame.create(RULES, 2, 7), (copy) => {
      copy.rng ^= 0xffff;
    });
  });

  it("bozuk hamle okunmaz", () => {
    expect(damaGame.parseMove({ type: "move", path: [1, 2] })).toEqual({ type: "move", path: [1, 2] });
    for (const bad of [null, {}, { type: "move" }, { type: "move", path: [1] }, { type: "move", path: [1, 64] }, { type: "move", path: "ab" }]) expect(damaGame.parseMove(bad)).toBeNull();
  });
});
