import { describe, expect, it } from "vitest";
import { defaultRules } from "../src/core";
import { decideSatranc } from "../src/satranc/ai";
import { satrancGame, type SatrancState } from "../src/satranc/game";
import { CASTLE_ALL, SATRANC_FIELDS, afterChess, chessKey, legalChess, squareName, startChess, type ChessPosition, type SatrancRules } from "../src/satranc/view";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<SatrancRules>(SATRANC_FIELDS);
const at = (name: string) => (8 - Number(name[1])) * 8 + name.charCodeAt(0) - 97;

/** FEN'in ilk dört alanı. */
function fen(text: string): ChessPosition {
  const [rows, side, castle, ep] = text.split(" ") as [string, string, string, string];
  const board: number[] = [];
  for (const ch of rows.replaceAll("/", "")) {
    if (/\d/.test(ch)) board.push(...Array.from({ length: Number(ch) }, () => 0));
    else board.push((ch === ch.toUpperCase() ? 1 : -1) * " PNBRQK".indexOf(ch.toUpperCase()));
  }
  return { board, side: side === "w" ? 1 : -1, castle: [..."KQkq"].reduce((n, c, i) => n | (castle.includes(c) ? 1 << i : 0), 0), ep: ep === "-" ? -1 : at(ep) };
}

const perft = (p: ChessPosition, depth: number): number => {
  const moves = legalChess(p);
  return depth === 1 ? moves.length : moves.reduce((n, m) => n + perft(afterChess(p, m), depth - 1), 0);
};

function stateFrom(text: string, over: Partial<SatrancState> = {}): SatrancState {
  const p = fen(text);
  return { ...satrancGame.create(RULES, 2, 1), white: 0, turn: p.side === 1 ? 0 : 1, board: [...(p.board as number[])], castle: p.castle, ep: p.ep, seen: [chessKey(p)], ...over };
}
const play = (s: SatrancState, ...moves: string[]) =>
  moves.reduce((st, m) => satrancGame.apply(st, st.turn, { type: "move", from: at(m.slice(0, 2)), to: at(m.slice(2, 4)), ...(m[4] ? { promo: Number(m[4]) } : {}) }), s);

describe("satranç hamle üretimi (bilinen perft sayıları)", () => {
  it("başlangıç: 20, 400, 8902", () => {
    const p: ChessPosition = { board: startChess(), side: 1, castle: CASTLE_ALL, ep: -1 };
    expect([1, 2, 3].map((d) => perft(p, d))).toEqual([20, 400, 8902]);
  });
  it("rok, geçerken alma ve terfi dolu konumlar", () => {
    expect([1, 2].map((d) => perft(fen("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -"), d))).toEqual([48, 2039]);
    expect([1, 2, 3, 4].map((d) => perft(fen("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -"), d))).toEqual([14, 191, 2812, 43238]);
    expect([1, 2, 3].map((d) => perft(fen("r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -"), d))).toEqual([6, 264, 9467]);
    expect([1, 2, 3].map((d) => perft(fen("rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -"), d))).toEqual([44, 1486, 62379]);
  }, 30_000);
});

describe("satranç kuralları", () => {
  it("çoban matı: kazanan ve yazım", () => {
    const s = play(satrancGame.create(RULES, 2, 1), "e2e4", "e7e5", "d1h5", "b8c6", "f1c4", "g8f6", "h5f7");
    expect(s.phase).toBe("over");
    expect(s.winners).toEqual([s.white]);
    expect(s.result!.notes[0]!.code).toBe("mate");
    expect(s.moves).toEqual(["e4", "e5", "Vh5", "Ac6", "Fc4", "Af6", "Vxf7#"]);
  });

  it("pat berabere: kazanan yok, yarımşar puan", () => {
    const s = play(stateFrom("7k/8/6K1/8/8/8/5Q2/8 w - -"), "f2f7");
    expect(s.result!.notes[0]!.code).toBe("stalemate");
    expect(s.winners).toEqual([]);
    expect(s.scores).toEqual([0.5, 0.5]);
  });

  it("rok: kale de gider, hak biter; tehdit altından geçilmez", () => {
    const s = play(stateFrom("4k3/8/8/8/8/8/8/R3K2R w KQ -"), "e1g1");
    expect(s.board[at("f1")]).toBe(4);
    expect(s.board[at("g1")]).toBe(6);
    expect(s.castle).toBe(0);
    expect(s.moves).toEqual(["O-O"]);
    const names = legalChess(fen("4kr2/8/8/8/8/8/8/R3K2R w KQ -")).filter((m) => m.from === at("e1")).map((m) => squareName(m.to));
    expect(names).not.toContain("g1");
    expect(names).toContain("c1");
  });

  it("geçerken alma yalnız hemen sonraki hamlede", () => {
    const s = play(stateFrom("4k3/3p4/8/4P3/8/8/8/4K3 b - -"), "d7d5");
    const taken = play(s, "e5d6");
    expect(taken.board[at("d5")]).toBe(0);
    expect(taken.moves.at(-1)).toBe("exd6");
    expect(() => play(play(s, "e1e2", "e8e7"), "e5d6")).toThrow();
  });

  it("terfi taşı seçilir; seçilmezse hamle geçersiz", () => {
    const start = stateFrom("8/P6k/8/8/8/8/8/K7 w - -");
    expect(play(start, "a7a82").board[at("a8")]).toBe(2);
    expect(play(start, "a7a85").moves).toEqual(["a8=V"]);
    expect(() => play(start, "a7a8")).toThrow();
  });

  it("50 hamle, üç tekrar ve yetersiz taş berabere", () => {
    expect(play(stateFrom("4k3/8/8/8/8/8/8/R3K3 w - -", { quiet: 99 }), "a1a2").result!.notes[0]!.code).toBe("drawQuiet");
    const shuffle = ["a1a2", "e8d8", "a2a1", "d8e8"];
    expect(play(stateFrom("4k3/8/8/8/8/8/8/R3K3 w - -"), ...shuffle, ...shuffle).result!.notes[0]!.code).toBe("drawRepeat");
    expect(play(stateFrom("4k3/8/8/8/8/8/4p3/4KB2 w - -"), "f1e2").result!.notes[0]!.code).toBe("drawDead");
  });

  it("pes eden kaybeder; çok oyunlu maçta renkler değişir", () => {
    let s = satrancGame.create({ games: 3 }, 2, 5);
    const first = s.white;
    s = satrancGame.next(satrancGame.apply(s, s.turn, { type: "resign" }));
    expect(s.white).toBe(1 - first);
    expect(s.scores[1 - first]).toBe(1);
  });
});

describe("satranç yapay zekâsı", () => {
  const best = (text: string, level: "medium" | "hard") => {
    const s = stateFrom(text, { moves: ["x"] });
    const m = decideSatranc(satrancGame.viewFor(s, s.turn), level, () => 0.5);
    return m.type === "move" ? squareName(m.from) + squareName(m.to) : m.type;
  };
  it("tek hamlede matı bulur", () => {
    expect(best("6k1/5ppp/8/8/8/8/8/R3K3 w - -", "medium")).toBe("a1a8");
    expect(best("6k1/5ppp/8/8/8/8/8/R3K3 w - -", "hard")).toBe("a1a8");
  });
  it("Zor iki hamlede matı bulur", () => {
    // 1. Kh8+ (kale fedası) değil: Vh7# hazırlığı yerine iki kaleyle merdiven matı.
    expect(["a6a7", "b5b7", "a6a8", "b5b8"]).toContain(best("7k/8/R7/1R6/8/8/8/K7 w - -", "hard"));
  });
  it("bedava veziri alır", () => {
    expect(best("4k3/8/8/3q4/4P3/8/8/4K3 w - -", "medium")).toBe("e4d5");
  });
});

describe("satranç oyunu", () => {
  it("botlarla oyun biter, Orta Kolay'ı yener", () => {
    let points = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const { view } = playOut(satrancGame, { rules: RULES, players: 2, seed, levels: ["medium", "easy"] });
      expect(view.phase).toBe("over");
      points += view.scores[0]!;
    }
    expect(points).toBeGreaterThanOrEqual(3);
  }, 40_000);

  it("görüş rastgelelik durumunu taşımaz", () => {
    expectNoLeak(satrancGame, satrancGame.create(RULES, 2, 7), (copy) => {
      copy.rng ^= 0xffff;
    });
  });

  it("bozuk hamle okunmaz", () => {
    expect(satrancGame.parseMove({ type: "move", from: 8, to: 0, promo: 5 })).toEqual({ type: "move", from: 8, to: 0, promo: 5 });
    for (const bad of [null, {}, { type: "move", from: 1 }, { type: "move", from: 1, to: 64 }, { type: "move", from: 1, to: 2, promo: 6 }, { type: "move", from: 1, to: 2, promo: 1 }]) expect(satrancGame.parseMove(bad)).toBeNull();
  });
});
