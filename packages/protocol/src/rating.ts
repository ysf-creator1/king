/**
 * Güç puanı ve unvanlar (docs/PUAN.md). Hesap yalnız sunucudadır (apps/server/src/ratings.ts); burada iki
 * tarafın ortak bildiği sınırlar ve ağdan giden biçimler durur. Yalnız çevrimiçi maçlar sayılır.
 */
import { GAME_KINDS, type GameKind } from "./lobby.js";

/** Unvanlar, alttan üste (rozetleri: tabure, sandalye, koltuk, taht). */
export const TITLE_IDS = ["cirak", "kalfa", "usta", "pir"] as const;
export type TitleId = (typeof TITLE_IDS)[number];
/** `TITLE_IDS` sırası. */
export type TitleIndex = 0 | 1 | 2 | 3;

/** Her oyunda başlangıç puanı. */
export const START_POINTS = 1000;
/** Tek oyunun puanında unvan sınırları. */
export const GAME_STEPS = [1000, 1100, 1250, 1400] as const;
/** Toplam puanda (bütün oyunlarda başlangıcın üstünde kazanılanların toplamı) unvan sınırları. */
export const TOTAL_STEPS = [0, 200, 600, 1200] as const;
/** Unvan, sınırın bu kadar altına inince düşer: sınırda her maçta gidip gelmesin. */
export const TITLE_SLACK = 20;
/** İlk maçlarda puan hızlı oynar; bu süre dolana dek "yeni" sayılır. */
export const NEW_MATCHES = 10;

/** Puana göre yeni unvan; `was` şimdiki unvan (düşerken pay tanınır). */
export function titleFor(points: number, steps: readonly number[], was: TitleIndex = 0): TitleIndex {
  let title: number = was;
  while (title < steps.length - 1 && points >= steps[title + 1]!) title++;
  while (title > 0 && points < steps[title]! - TITLE_SLACK) title--;
  return title as TitleIndex;
}

export interface GameRating {
  readonly points: number;
  /** Bu oyunda sayılan maçlar. */
  readonly matches: number;
  readonly title: TitleIndex;
}

/** Bir oyuncunun bütün puanları (yalnız kendisine gider). */
export interface Ratings {
  readonly total: number;
  readonly title: TitleIndex;
  /** Yalnız sayılan maçı olan oyunlar. */
  readonly games: Readonly<Partial<Record<GameKind, GameRating>>>;
}

/** Masadaki oyuncunun herkese görünen puanı: odanın oyununda ve toplamda. */
export interface SeatRating extends GameRating {
  readonly total: number;
  readonly totalTitle: TitleIndex;
}

/** Biten maçın bir oyuncunun puanına etkisi. */
export interface RatingChange {
  readonly delta: number;
  readonly points: number;
  readonly title: TitleIndex;
  /** Maçtan önceki unvan. */
  readonly was: TitleIndex;
}

/** Taşıma kodu: puanı başka telefona geçirir. */
export const CARRY_CODE_LENGTH = 8;
export const CARRY_TTL_MS = 10 * 60_000;

/** "1234 5678" gibi yazımlardan taşıma kodu; geçersizse null. */
export function normalizeCarryCode(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 32) return null;
  const digits = raw.replace(/[\s-]/g, "");
  return new RegExp(`^\\d{${CARRY_CODE_LENGTH}}$`).test(digits) ? digits : null;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isTitle = (v: unknown): v is TitleIndex => v === 0 || v === 1 || v === 2 || v === 3;
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Sunucudan gelen ya da cihazda saklanan puanlar; bozuksa null, bilinmeyen oyunlar atılır. */
export function readRatings(raw: unknown): Ratings | null {
  if (!isObject(raw) || !isCount(raw.total) || !isTitle(raw.title) || !isObject(raw.games)) return null;
  const games: Partial<Record<GameKind, GameRating>> = {};
  for (const kind of GAME_KINDS) {
    const g = raw.games[kind];
    if (isObject(g) && isCount(g.points) && isCount(g.matches) && isTitle(g.title)) games[kind] = { points: g.points, matches: g.matches, title: g.title };
  }
  return { total: raw.total, title: raw.title, games };
}
