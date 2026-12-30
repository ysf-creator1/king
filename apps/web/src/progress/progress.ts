/**
 * Kademeler ve rozetler (testçi önerisi, 23.12.2026): bilgisayara karşı biten maçlardan cihazda birikir
 * (`king.progress`). Sonuç listeleri sınırlı tutulduğu için (en eskiler düşer) sayılar ayrı birikir;
 * ilk açılışta eski sonuçlardan bir kez doldurulur. Para, puan satın alma, şans kutusu yok.
 *
 * Kademe her oyunda ayrı: Çaylak → Gedikli (Orta ya da Zor'a karşı 5 galibiyet) → Masa Kurdu (Zor'a karşı 15)
 * → Baş Köşe (Zor'a karşı 40). Şans oyunlarında seviye seçilmediği için bütün galibiyetler sayılır.
 */
import type { Level } from "@king/games";
import { isCharacterId, type CharacterId } from "../bots/characters";
import { GAMES, gameInfo, type GameId, type SectionId } from "../games/catalog";

export const RANK_IDS = ["caylak", "gedikli", "masaKurdu", "basKose"] as const;
export type RankId = (typeof RANK_IDS)[number];
/** Kademe eşikleri: Gedikli, Masa Kurdu, Baş Köşe. */
export const RANK_NEEDS = [5, 15, 40] as const;

export const BADGE_IDS = [
  "ilkCay",
  "mudavim",
  "kibar",
  "seri",
  "durdurulamaz",
  "zorLokma",
  "cokYonlu",
  "ocakci",
  "kartci",
  "tasci",
  "zarci",
  "hamleci",
  "sozUstasi",
  "rovansci",
  "geceKusu",
  "usta",
  "pir",
  "masaSahibi",
  "sohbetEhli",
] as const;
export type BadgeId = (typeof BADGE_IDS)[number];

export const BADGE_ICONS: Readonly<Record<BadgeId, string>> = {
  ilkCay: "☕",
  mudavim: "📅",
  kibar: "🤝",
  seri: "🔥",
  durdurulamaz: "⚡",
  zorLokma: "🧱",
  cokYonlu: "🧭",
  ocakci: "🏠",
  kartci: "🃏",
  tasci: "🀄",
  zarci: "🎲",
  hamleci: "♟️",
  sozUstasi: "🔤",
  rovansci: "🔁",
  geceKusu: "🦉",
  usta: "🎖️",
  pir: "👑",
  masaSahibi: "🫖",
  sohbetEhli: "💬",
};

/** Bir oyundaki birikim: seviyeye göre galibiyet (Kolay, Orta, Zor) ve biten maç sayısı. */
export interface GameTally {
  readonly w: readonly [number, number, number];
  readonly p: number;
}

export type Counter = "hosted" | "reacted";

export interface Progress {
  readonly v: 1;
  readonly games: Readonly<Partial<Record<GameId, GameTally>>>;
  /** Maç bitirilen ayrı gün sayısı ve son gün (yerel tarih, YYYY-AA-GG). */
  readonly days: number;
  readonly lastDay: string;
  /** Üst üste yarıda bırakılmadan biten maçlar. */
  readonly finishedRun: number;
  /** Üst üste kazanılan maçlar (yarıda bırakılan seriyi bozar). */
  readonly winRun: number;
  /** Karakterlere karşı: [kazandığım, kaybettiğim] (o karakter masadayken). */
  readonly vs: Readonly<Partial<Record<CharacterId, readonly [number, number]>>>;
  /** Beni yenen, henüz rövanşını almadığım karakterler. */
  readonly owe: readonly CharacterId[];
  readonly rematches: number;
  /** Gece 00.00–05.00 arası biten maçlar. */
  readonly night: number;
  readonly hosted: number;
  readonly reacted: number;
  /** Kazanılan rozetler ve anı (ms). */
  readonly badges: Readonly<Partial<Record<BadgeId, number>>>;
  /** İşlenen son sonuçların anı: yeni oyunlar ve King ayrı. */
  readonly seen: { readonly tables: number; readonly king: number };
  /** Eski sonuçlardan ilk doldurma yapıldı mı (kaynak başına). */
  readonly seeded: { readonly tables: boolean; readonly king: boolean };
}

export const EMPTY_PROGRESS: Progress = {
  v: 1,
  games: {},
  days: 0,
  lastDay: "",
  finishedRun: 0,
  winRun: 0,
  vs: {},
  owe: [],
  rematches: 0,
  night: 0,
  hosted: 0,
  reacted: 0,
  badges: {},
  seen: { tables: 0, king: 0 },
  seeded: { tables: false, king: false },
};

/** Biten (ya da yarıda bırakılan) bir maç. */
export interface MatchRecord {
  readonly game: GameId;
  /** Rakiplerin seviyesi (King'de en zayıf rakip). */
  readonly level: Level;
  readonly won: boolean;
  readonly abandoned: boolean;
  /** Berabere bitti (satranç, dama): kayıp sayılmaz, galibiyet serisini bozmaz. */
  readonly draw?: boolean;
  readonly endedAt: number;
  /** Masadaki karakterler. */
  readonly cast: readonly CharacterId[];
  /** Ben kazanamadıysam birinci olan karakterler. */
  readonly beatBy: readonly CharacterId[];
}

const LEVEL_INDEX: Record<Level, 0 | 1 | 2> = { easy: 0, medium: 1, hard: 2 };

function dayKey(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Kademe ve sonraki kademe için durum. */
export interface RankInfo {
  readonly rank: RankId;
  readonly index: number;
  /** Sonraki kademe (en üstteyse null): sayılan galibiyet ve gereken. */
  readonly next: { readonly rank: RankId; readonly have: number; readonly need: number } | null;
}

export function rankOf(game: GameId, tally: GameTally | undefined): RankInfo {
  const [easy, medium, hard] = tally?.w ?? [0, 0, 0];
  const chance = gameInfo(game).chance === true;
  const counts = chance ? [easy + medium + hard, easy + medium + hard, easy + medium + hard] : [medium + hard, hard, hard];
  let index = 0;
  while (index < RANK_NEEDS.length && counts[index]! >= RANK_NEEDS[index]!) index++;
  const next = index < RANK_NEEDS.length ? { rank: RANK_IDS[index + 1]!, have: counts[index]!, need: RANK_NEEDS[index]! } : null;
  return { rank: RANK_IDS[index]!, index, next };
}

/** Maçı birikime ekler (rozetleri vermez: `award`). */
export function applyMatch(p: Progress, m: MatchRecord): Progress {
  const tally = p.games[m.game] ?? { w: [0, 0, 0] as const, p: 0 };
  if (m.abandoned) {
    const vs = { ...p.vs };
    for (const id of m.cast) {
      const [w, l] = vs[id] ?? [0, 0];
      vs[id] = [w, l + 1];
    }
    return { ...p, finishedRun: 0, winRun: 0, vs };
  }
  const w = [...tally.w] as [number, number, number];
  if (m.won) w[LEVEL_INDEX[m.level]]++;
  const day = dayKey(m.endedAt);
  const hour = new Date(m.endedAt).getHours();
  const vs = { ...p.vs };
  for (const id of m.draw ? [] : m.cast) {
    const [won, lost] = vs[id] ?? [0, 0];
    vs[id] = m.won ? [won + 1, lost] : [won, lost + 1];
  }
  const revenge = m.won && m.cast.some((id) => p.owe.includes(id));
  const owe = m.won ? p.owe.filter((id) => !m.cast.includes(id)) : [...new Set([...p.owe, ...m.beatBy])];
  return {
    ...p,
    games: { ...p.games, [m.game]: { w, p: tally.p + 1 } },
    days: day === p.lastDay ? p.days : p.days + 1,
    lastDay: day,
    finishedRun: p.finishedRun + 1,
    winRun: m.won ? p.winRun + 1 : m.draw ? p.winRun : 0,
    vs,
    owe,
    rematches: p.rematches + (revenge ? 1 : 0),
    night: p.night + (hour < 5 ? 1 : 0),
  };
}

const READY = GAMES.filter((g) => g.ready);
const sectionGames = (section: SectionId) => READY.filter((g) => g.section === section).map((g) => g.id);

/** Şu an koşulu sağlanan rozetler. */
export function qualifying(p: Progress): BadgeId[] {
  const tallies = Object.entries(p.games) as [GameId, GameTally][];
  const finished = tallies.reduce((n, [, t]) => n + t.p, 0);
  const wonIn = new Set(tallies.filter(([, t]) => t.w[0] + t.w[1] + t.w[2] > 0).map(([g]) => g));
  const hardWins = tallies.filter(([g]) => !gameInfo(g).chance).reduce((n, [, t]) => n + t.w[2], 0);
  const ranks = tallies.map(([g, t]) => rankOf(g, t).index);
  const allWon = (section: SectionId) => sectionGames(section).every((g) => wonIn.has(g));
  const checks: Record<BadgeId, boolean> = {
    ilkCay: finished >= 1,
    mudavim: p.days >= 7,
    kibar: p.finishedRun >= 10,
    seri: p.winRun >= 3,
    durdurulamaz: p.winRun >= 5,
    zorLokma: hardWins >= 10,
    cokYonlu: wonIn.size >= 5,
    ocakci: READY.every((g) => (p.games[g.id]?.p ?? 0) > 0),
    kartci: allWon("cards"),
    tasci: allWon("tiles"),
    zarci: (["tavla", "turnuvaTavla"] as const).every((g) => wonIn.has(g)),
    hamleci: (["dama", "satranc"] as const).every((g) => wonIn.has(g)),
    sozUstasi: allWon("words"),
    rovansci: p.rematches >= 1,
    geceKusu: p.night >= 1,
    usta: ranks.some((r) => r >= 2),
    pir: ranks.some((r) => r >= 3),
    masaSahibi: p.hosted >= 5,
    sohbetEhli: p.reacted >= 25,
  };
  return BADGE_IDS.filter((id) => checks[id]);
}

/** Koşulu yeni sağlanan rozetleri verir; rozet bir kez kazanılınca kalır (seri bozulsa da). */
export function award(p: Progress, at: number): { progress: Progress; fresh: BadgeId[] } {
  const fresh = qualifying(p).filter((id) => p.badges[id] === undefined);
  if (fresh.length === 0) return { progress: p, fresh };
  const badges = { ...p.badges };
  for (const id of fresh) badges[id] = at;
  return { progress: { ...p, badges }, fresh };
}

const KEY = "king.progress";

const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** Kayıt bozuksa boş başlar (sonra eski sonuçlardan yeniden doldurulur). */
export function loadProgress(storage: Storage | undefined = globalThis.localStorage): Progress {
  try {
    const raw = JSON.parse(storage?.getItem(KEY) ?? "null") as Partial<Progress> | null;
    if (!raw || raw.v !== 1) return EMPTY_PROGRESS;
    const games: Partial<Record<GameId, GameTally>> = {};
    for (const g of GAMES) {
      const t = raw.games?.[g.id];
      if (t && Array.isArray(t.w)) games[g.id] = { w: [count(t.w[0]), count(t.w[1]), count(t.w[2])], p: count(t.p) };
    }
    const vs: Partial<Record<CharacterId, readonly [number, number]>> = {};
    for (const [id, pair] of Object.entries(raw.vs ?? {})) if (isCharacterId(id) && Array.isArray(pair)) vs[id] = [count(pair[0]), count(pair[1])];
    const badges: Partial<Record<BadgeId, number>> = {};
    for (const id of BADGE_IDS) if (typeof raw.badges?.[id] === "number") badges[id] = raw.badges[id];
    return {
      v: 1,
      games,
      days: count(raw.days),
      lastDay: typeof raw.lastDay === "string" ? raw.lastDay : "",
      finishedRun: count(raw.finishedRun),
      winRun: count(raw.winRun),
      vs,
      owe: Array.isArray(raw.owe) ? raw.owe.filter(isCharacterId) : [],
      rematches: count(raw.rematches),
      night: count(raw.night),
      hosted: count(raw.hosted),
      reacted: count(raw.reacted),
      badges,
      seen: { tables: count(raw.seen?.tables), king: count(raw.seen?.king) },
      seeded: { tables: raw.seeded?.tables === true, king: raw.seeded?.king === true },
    };
  } catch {
    return EMPTY_PROGRESS;
  }
}

export function saveProgress(p: Progress, storage: Storage | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(KEY, JSON.stringify(p));
  } catch {
    // Depolama dolu ya da kapalı: bu oturumda bellekte sürer.
  }
}
