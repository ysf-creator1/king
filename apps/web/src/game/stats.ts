/**
 * Bilgisayara karşı biten oyunların istatistiği (localStorage `king.stats`).
 * Her oyun bitince bir kez yazılır (oturum kimliğiyle tekrar önlenir); özet ekranda hesaplanır.
 */
import { AVAILABLE_DIFFICULTIES, type Difficulty } from "@king/ai";
import { CONTRACT_KINDS, SEATS, type ContractKind, type SelectionMode } from "@king/engine";
import { HUMAN_SEAT, type GameSession } from "./session";
import type { CharacterId } from "../bots/characters";
import { characterByName } from "../bots/characterNames";

export const STATS_VERSION = 1;
/** En çok bu kadar oyun saklanır (en eskiler düşer). Bir kayıt ≈ 1 KB. */
export const MAX_GAMES = 300;

const KEY = "king.stats";

export interface HandResult {
  readonly contract: ContractKind;
  /** Kontratı insan mı seçti. */
  readonly mine: boolean;
  /** İnsanın bu eldeki puanı. */
  readonly score: number;
}

export interface GameResult {
  readonly id: string;
  readonly endedAt: number;
  /** Sağdaki, karşıdaki, soldaki rakibin seviyesi. */
  readonly levels: readonly Difficulty[];
  readonly selectionMode: SelectionMode;
  /** Oyun boyunca eğitici destekler açık mıydı (bitiş anındaki ayar). */
  readonly coached: boolean;
  readonly score: number;
  /** 1–4. Eşit puanlılar aynı sırayı paylaşır; King yapan tek başına birinci. */
  readonly place: number;
  /** Birinciliği (eşitlik dahil) paylaştı mı. */
  readonly won: boolean;
  readonly kingBy: "me" | "other" | null;
  readonly hands: readonly HandResult[];
  /** Masadaki karakterler ve (kazanamadıysam) birinci olanlar: kademe, rozet ve karakter kartı için. */
  readonly cast?: readonly CharacterId[];
  readonly beatBy?: readonly CharacterId[];
}

export interface StatsData {
  readonly version: typeof STATS_VERSION;
  /** Eskiden yeniye. */
  readonly games: readonly GameResult[];
}

export const EMPTY_STATS: StatsData = { version: STATS_VERSION, games: [] };

/** Bitmiş oturumun sonucu; oyun bitmediyse null. */
export function resultOf(session: GameSession, coached: boolean): GameResult | null {
  const { state, seats } = session;
  if (state.phase !== "gameOver") return null;
  const me = state.totals[HUMAN_SEAT];
  const king = state.kingBy;
  // King yapılan oyunda King yapan birinci, diğerleri puana göre arkasından gelir.
  const ahead = SEATS.filter((s) => s !== HUMAN_SEAT && s !== king && state.totals[s] > me).length;
  const place = king === HUMAN_SEAT ? 1 : king !== null ? 2 + ahead : 1 + ahead;
  const characterOf = (seat: number) => characterByName(seats[seat]?.kind === "bot" ? seats[seat].name : undefined)?.id;
  const best = Math.max(...SEATS.map((s) => state.totals[s]));
  const firsts = king !== null ? [king] : SEATS.filter((s) => state.totals[s] === best);
  const cast = SEATS.filter((s) => s !== HUMAN_SEAT).flatMap((s) => characterOf(s) ?? []);
  const beatBy = place === 1 ? [] : firsts.flatMap((s) => (s === HUMAN_SEAT ? [] : (characterOf(s) ?? [])));
  return {
    id: session.id,
    endedAt: session.updatedAt,
    levels: seats.slice(1).map((s) => s.difficulty ?? "easy"),
    selectionMode: state.rules.selectionMode,
    coached,
    score: me,
    place,
    won: place === 1,
    kingBy: king === null ? null : king === HUMAN_SEAT ? "me" : "other",
    hands: state.history.map((h) => ({ contract: h.contract, mine: h.selector === HUMAN_SEAT, score: h.scores[HUMAN_SEAT] })),
    ...(cast.length > 0 ? { cast, beatBy } : {}),
  };
}

/** Sonucu ekler; aynı oyun ikinci kez yazılmaz. */
export function withResult(stats: StatsData, result: GameResult): StatsData {
  if (stats.games.some((g) => g.id === result.id)) return stats;
  return { version: STATS_VERSION, games: [...stats.games, result].slice(-MAX_GAMES) };
}

function isResult(value: unknown): value is GameResult {
  if (typeof value !== "object" || value === null) return false;
  const g = value as Partial<GameResult>;
  return (
    typeof g.id === "string" &&
    typeof g.endedAt === "number" &&
    typeof g.score === "number" &&
    typeof g.place === "number" &&
    g.place >= 1 &&
    g.place <= 4 &&
    typeof g.won === "boolean" &&
    Array.isArray(g.levels) &&
    g.levels.every((l) => AVAILABLE_DIFFICULTIES.includes(l)) &&
    Array.isArray(g.hands) &&
    g.hands.every((h) => typeof h === "object" && h !== null && CONTRACT_KINDS.includes(h.contract) && typeof h.score === "number")
  );
}

export function normalizeStats(raw: unknown): StatsData {
  if (typeof raw !== "object" || raw === null) return EMPTY_STATS;
  const games = (raw as { games?: unknown }).games;
  if (!Array.isArray(games)) return EMPTY_STATS;
  return { version: STATS_VERSION, games: games.filter(isResult).slice(-MAX_GAMES) };
}

export function loadStats(storage: Storage | undefined = globalThis.localStorage): StatsData {
  try {
    const raw = storage?.getItem(KEY);
    return raw ? normalizeStats(JSON.parse(raw)) : EMPTY_STATS;
  } catch {
    return EMPTY_STATS;
  }
}

export function saveStats(stats: StatsData, storage: Storage | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(KEY, JSON.stringify(stats));
  } catch {
    // Depolama doluysa ya da kapalıysa istatistik yalnız bu oturumda kalır.
  }
}

export interface LevelSummary {
  readonly played: number;
  readonly won: number;
}

export interface ContractSummary {
  readonly contract: ContractKind;
  /** Oynanan el sayısı ve insanın el başına ortalama puanı. */
  readonly played: number;
  readonly average: number;
  /** İnsanın seçtiği eller. */
  readonly chosen: number;
  readonly chosenAverage: number | null;
}

export interface StatsSummary {
  readonly played: number;
  readonly won: number;
  /** 0–1 */
  readonly winRate: number;
  readonly averageScore: number;
  readonly bestScore: number;
  readonly worstScore: number;
  readonly averagePlace: number;
  /** Sondan geriye kesintisiz kazanılan oyun. */
  readonly currentStreak: number;
  readonly bestStreak: number;
  readonly kingsMade: number;
  /** 1., 2., 3., 4. bitirme sayısı. */
  readonly places: readonly [number, number, number, number];
  /** Masadaki en güçlü rakibe göre. Hiç oynanmayan seviye yazılmaz. */
  readonly byLevel: readonly (LevelSummary & { readonly level: Difficulty })[];
  /** Hiç oynanmayan kontrat yazılmaz. */
  readonly byContract: readonly ContractSummary[];
  /** Son oyunlar, yeniden eskiye. */
  readonly recent: readonly GameResult[];
}

const rank = (d: Difficulty) => AVAILABLE_DIFFICULTIES.indexOf(d);

export function hardestLevel(levels: readonly Difficulty[]): Difficulty {
  return levels.reduce((a, b) => (rank(b) > rank(a) ? b : a), "easy");
}

const mean = (xs: readonly number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);

/** Özet; hiç oyun yoksa null. */
export function summarize(stats: StatsData, recentCount = 10): StatsSummary | null {
  const games = stats.games;
  if (games.length === 0) return null;
  const won = games.filter((g) => g.won).length;
  let run = 0;
  let bestStreak = 0;
  for (const g of games) {
    run = g.won ? run + 1 : 0;
    bestStreak = Math.max(bestStreak, run);
  }
  const places: [number, number, number, number] = [0, 0, 0, 0];
  for (const g of games) places[g.place - 1]!++;

  const byLevel = AVAILABLE_DIFFICULTIES.map((level) => {
    const at = games.filter((g) => hardestLevel(g.levels) === level);
    return { level, played: at.length, won: at.filter((g) => g.won).length };
  }).filter((l) => l.played > 0);

  const hands = games.flatMap((g) => g.hands);
  const byContract = CONTRACT_KINDS.map((contract) => {
    const all = hands.filter((h) => h.contract === contract);
    const mine = all.filter((h) => h.mine);
    return {
      contract,
      played: all.length,
      average: mean(all.map((h) => h.score)),
      chosen: mine.length,
      chosenAverage: mine.length === 0 ? null : mean(mine.map((h) => h.score)),
    };
  }).filter((c) => c.played > 0);

  const scores = games.map((g) => g.score);
  return {
    played: games.length,
    won,
    winRate: won / games.length,
    averageScore: mean(scores),
    bestScore: Math.max(...scores),
    worstScore: Math.min(...scores),
    averagePlace: mean(games.map((g) => g.place)),
    currentStreak: run,
    bestStreak,
    kingsMade: games.filter((g) => g.kingBy === "me").length,
    places,
    byLevel,
    byContract,
    recent: games.slice(-recentCount).reverse(),
  };
}
