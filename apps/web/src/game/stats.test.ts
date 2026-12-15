import type { Difficulty } from "@king/ai";
import { CLASSIC_RULES, type ContractKind, type HandRecord, type PerSeat, type Seat } from "@king/engine";
import { describe, expect, it } from "vitest";
import { newSession, type GameSession } from "./session";
import {
  EMPTY_STATS,
  MAX_GAMES,
  hardestLevel,
  loadStats,
  normalizeStats,
  resultOf,
  saveStats,
  summarize,
  withResult,
  type GameResult,
  type StatsData,
} from "./stats";

function session(levels: readonly [Difficulty, Difficulty, Difficulty] = ["easy", "medium", "easy"]): GameSession {
  return newSession({
    rules: CLASSIC_RULES,
    seed: 7,
    opponents: [
      { name: "A", kind: "bot", difficulty: levels[0] },
      { name: "B", kind: "bot", difficulty: levels[1] },
      { name: "C", kind: "bot", difficulty: levels[2] },
    ],
    humanName: "Sen",
    now: 100,
  });
}

function hand(contract: ContractKind, selector: Seat, mine: number): HandRecord {
  return { handIndex: 0, selector, contract, trump: null, scores: [mine, 0, 0, -mine] as PerSeat<number>, tricksPlayed: 13 };
}

function ended(totals: readonly [number, number, number, number], kingBy: Seat | null = null, history: HandRecord[] = []): GameSession {
  const s = session();
  return { ...s, updatedAt: 500, state: { ...s.state, phase: "gameOver", totals: totals as PerSeat<number>, kingBy, history } };
}

function game(id: string, patch: Partial<GameResult> = {}): GameResult {
  return { id, endedAt: 1, levels: ["easy", "easy", "easy"], selectionMode: "secmeli", coached: false, score: 0, place: 2, won: false, kingBy: null, hands: [], ...patch };
}

const data = (games: GameResult[]): StatsData => ({ version: 1, games });

describe("oyun sonucu", () => {
  it("bitmemiş oyunun sonucu yok", () => {
    expect(resultOf(session(), false)).toBeNull();
  });

  it("sıra puana göre; eşit birinciler birlikte kazanır", () => {
    expect(resultOf(ended([10, 20, 10, -40]), false)).toMatchObject({ place: 2, won: false, score: 10 });
    expect(resultOf(ended([20, 20, -10, -30]), false)).toMatchObject({ place: 1, won: true });
    expect(resultOf(ended([-100, 50, 30, 20]), false)).toMatchObject({ place: 4, won: false });
  });

  it("King yapan puanı düşük olsa da birinci", () => {
    expect(resultOf(ended([100, 50, 30, -180], 2), false)).toMatchObject({ place: 2, won: false, kingBy: "other" });
    expect(resultOf(ended([10, 50, 30, -90], 2), false)).toMatchObject({ place: 3, won: false });
    expect(resultOf(ended([-50, 100, 30, -80], 0), false)).toMatchObject({ place: 1, won: true, kingBy: "me" });
  });

  it("eller, seviyeler, kimin seçtiği ve eğitici mod yazılır", () => {
    const r = resultOf(ended([0, 0, 0, 0], null, [hand("kupa", 0, -60), hand("koz", 2, 150)]), true)!;
    expect(r).toMatchObject({ id: session().id, endedAt: 500, levels: ["easy", "medium", "easy"], selectionMode: "secmeli", coached: true });
    expect(r.hands).toEqual([
      { contract: "kupa", mine: true, score: -60 },
      { contract: "koz", mine: false, score: 150 },
    ]);
  });
});

describe("istatistik kaydı", () => {
  it("aynı oyun iki kez yazılmaz; en çok MAX_GAMES saklanır", () => {
    const once = withResult(EMPTY_STATS, game("a"));
    expect(withResult(once, game("a"))).toBe(once);
    let s = EMPTY_STATS;
    for (let i = 0; i < MAX_GAMES + 5; i++) s = withResult(s, game(String(i)));
    expect(s.games).toHaveLength(MAX_GAMES);
    expect(s.games[0]!.id).toBe("5");
  });

  it("bozuk kayıtlar atlanır, okunamayan veri boş sayılır", () => {
    expect(normalizeStats(null)).toEqual(EMPTY_STATS);
    expect(normalizeStats({ games: "x" })).toEqual(EMPTY_STATS);
    const good = game("ok");
    const n = normalizeStats({ games: [good, { id: 3 }, game("bad", { place: 7 }), game("lvl", { levels: ["god"] as unknown as Difficulty[] })] });
    expect(n.games).toEqual([good]);

    localStorage.setItem("king.stats", "{bozuk");
    expect(loadStats()).toEqual(EMPTY_STATS);
    saveStats(data([good]));
    expect(loadStats().games).toEqual([good]);
    localStorage.clear();
  });
});

describe("özet", () => {
  it("oyun yoksa özet yok", () => {
    expect(summarize(EMPTY_STATS)).toBeNull();
  });

  it("kazanma, seriler, sıralar ve puanlar", () => {
    const games = [
      game("1", { won: true, place: 1, score: 200 }),
      game("2", { won: true, place: 1, score: 100, kingBy: "me" }),
      game("3", { won: true, place: 1, score: 50 }),
      game("4", { won: false, place: 3, score: -150 }),
      game("5", { won: true, place: 1, score: 10 }),
      game("6", { won: false, place: 4, score: -210 }),
    ];
    const s = summarize(data(games))!;
    expect(s).toMatchObject({ played: 6, won: 4, bestScore: 200, worstScore: -210, bestStreak: 3, currentStreak: 0, kingsMade: 1 });
    expect(s.winRate).toBeCloseTo(4 / 6);
    expect(s.averageScore).toBe(0);
    expect(s.averagePlace).toBeCloseTo(11 / 6);
    expect(s.places).toEqual([4, 0, 1, 1]);
    expect(s.recent.map((g) => g.id)).toEqual(["6", "5", "4", "3", "2", "1"]);
    expect(summarize(data(games), 2)!.recent.map((g) => g.id)).toEqual(["6", "5"]);
    expect(summarize(data([...games, game("7", { won: true, place: 1 })]))!.currentStreak).toBe(1);
  });

  it("seviye: masadaki en güçlü rakip; oynanmayan seviye yazılmaz", () => {
    expect(hardestLevel(["easy", "expert", "medium"])).toBe("expert");
    const s = summarize(
      data([
        game("1", { levels: ["easy", "hard", "easy"], won: true, place: 1 }),
        game("2", { levels: ["hard", "medium", "hard"] }),
        game("3", { levels: ["easy", "easy", "easy"], won: true, place: 1 }),
      ]),
    )!;
    expect(s.byLevel).toEqual([
      { level: "easy", played: 1, won: 1 },
      { level: "hard", played: 2, won: 1 },
    ]);
  });

  it("kontrat: el başına ortalama ve insanın seçtiği eller", () => {
    const s = summarize(
      data([
        game("1", {
          hands: [
            { contract: "kupa", mine: true, score: -60 },
            { contract: "kupa", mine: false, score: 0 },
            { contract: "koz", mine: false, score: 300 },
          ],
        }),
        game("2", { hands: [{ contract: "kupa", mine: true, score: -30 }] }),
      ]),
    )!;
    expect(s.byContract).toEqual([
      { contract: "kupa", played: 3, average: -30, chosen: 2, chosenAverage: -45 },
      { contract: "koz", played: 1, average: 300, chosen: 0, chosenAverage: null },
    ]);
  });
});
