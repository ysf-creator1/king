/**
 * Güç puanı (docs/PUAN.md): satrançtaki Elo'nun çok oyunculu hali. `rate` saf hesaptır; `Ratings` oyuncuların
 * puanlarını tutar ve tek dosyaya yazar. Oyuncu, cihaz anahtarından türetilen kimliktir (`playerId`): ad, adres
 * ya da oda bilgisi saklanmaz.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import {
  GAME_KINDS,
  GAME_STEPS,
  NEW_MATCHES,
  START_POINTS,
  TOTAL_STEPS,
  titleFor,
  type BotLevel,
  type GameKind,
  type GameRating,
  type RatingChange,
  type Ratings as PublicRatings,
  type SeatRating,
  type TitleIndex,
} from "@king/protocol";

/** Bir maçta en çok kaç puan oynar: şansı bol oyunda az, ustalık oyununda çok. */
export const GAME_SPEED: Readonly<Record<GameKind, number>> = {
  satranc: 40,
  dama: 40,
  kelimeDizme: 32,
  kelimeYarisi: 32,
  wordRace: 32,
  king: 28,
  batak: 24,
  ucluBatak: 24,
  ucBesSekiz: 24,
  turnuvaTavla: 24,
  tavla: 20,
  okey: 20,
  yuzBir: 20,
  perisan: 20,
  domino: 20,
  kastet: 20,
  pisti: 16,
  pisYedili: 16,
  papazKimde: 10,
  kizTavlasi: 10,
};
/** Yapay zekânın sabit puanı. */
export const BOT_POINTS: Readonly<Record<BotLevel, number>> = { easy: 850, medium: 1000, hard: 1150, expert: 1250 };
/** Yapay zekâya (ve kimliği bilinmeyen oyuncuya) karşı sonuç bu kadar etkiler. */
export const BOT_WEIGHT = 0.25;
/** Puan bunun altına inmez. */
export const MIN_POINTS = 100;

/** Aynı iki kişinin o gün kaçıncı maçı (0'dan): rövanş tam sayılır, uzayınca değeri azalır. */
export const repeatWeight = (played: number): number => (played < 5 ? 1 : played < 10 ? 0.5 : 0.25);

export interface Entrant {
  /** Oyuncu kimliği; yapay zekâda ve kimliği bilinmeyende null. */
  readonly id: string | null;
  readonly points: number;
  readonly matches: number;
  /** Eşli oyunda takım; tek oynayanda koltuk numarası. */
  readonly team: number;
  /** Sıralama (küçük olan üstte, eşitler berabere); parti bitmediyse null. */
  readonly place: number | null;
  /** Masadan kalktıysa kaçıncı kalkan (0'dan). Kalkan, kalanlara ve sonra kalkanlara yenilmiş sayılır. */
  readonly quit: number | null;
  /** Parti bittiğinde masada değildi, yerine yapay zekâ oynuyordu: kazanamaz. */
  readonly away: boolean;
}

/** `a`nın `b`ye karşı sonucu: 1 yendi, 0,5 berabere, 0 yenildi, null sayılmaz. */
function outcome(a: Entrant, b: Entrant): number | null {
  if (a.quit !== null || b.quit !== null) {
    if (a.quit === null) return 1;
    if (b.quit === null) return 0;
    return a.quit > b.quit ? 1 : 0;
  }
  if (a.place === null || b.place === null) return null;
  const score = a.place < b.place ? 1 : a.place > b.place ? 0 : 0.5;
  // Masada olmayanın yerine oynayan yapay zekâ ona kazandırmaz, rakibine de kaybettirmez.
  if ((a.away && score > 0) || (b.away && score < 1)) return null;
  return score;
}

/**
 * Her koltuğun puan değişimi; sayılmayanda null. Her rakiple ayrı ayrı karşılaştırılır, ortalaması alınır.
 * Eşli oyunda takımların ortalama puanı geçer. Karşısında kimliği bilinen en az bir insan olmayanın maçı sayılmaz.
 */
export function rate(entrants: readonly Entrant[], speed: number, pairWeight: (a: string, b: string) => number = () => 1): (number | null)[] {
  const strength = entrants.map((e) => {
    const team = entrants.filter((x) => x.team === e.team);
    return team.reduce((sum, x) => sum + x.points, 0) / team.length;
  });
  return entrants.map((me, i) => {
    if (me.id === null) return null;
    const alone = entrants.some((x) => x !== me && x.team === me.team && (x.quit !== null || x.away));
    let sum = 0;
    let rivals = 0;
    let people = 0;
    entrants.forEach((other, j) => {
      if (other.team === me.team || other.id === me.id) return;
      rivals++;
      const score = outcome(me, other);
      // Eşi masadan kalkan, onsuz kaybettiği için puan yitirmez.
      if (score === null || (score < 0.5 && alone && me.quit === null)) return;
      if (other.id !== null) people++;
      const expected = 1 / (1 + 10 ** ((strength[j]! - strength[i]!) / 400));
      sum += (other.id === null ? BOT_WEIGHT : pairWeight(me.id!, other.id)) * (score - expected);
    });
    if (people === 0) return null;
    const pace = me.matches < NEW_MATCHES ? 2 : 1;
    return (speed * pace * sum) / rivals;
  });
}

/** Partinin sonunda sıralama: kazananlar önde, gerisi puana göre; hangi yönün iyi olduğu kazanandan anlaşılır. */
export function placesOf(scores: readonly number[], winners: readonly number[], teamOf: (seat: number) => number): number[] {
  const total = scores.map((_, seat) => scores.reduce((sum, v, other) => (teamOf(other) === teamOf(seat) ? sum + v : sum), 0));
  const won = scores.map((_, seat) => winners.some((w) => teamOf(w) === teamOf(seat)));
  const best = winners[0] === undefined ? 0 : total[winners[0]]!;
  const lowWins = total.some((v, seat) => !won[seat] && v > best);
  if (winners.length === 0) return scores.map(() => 0);
  const ahead = (a: number, b: number) => (won[a] !== won[b] ? won[a]! : !won[a] && (lowWins ? total[a]! < total[b]! : total[a]! > total[b]!));
  return scores.map((_, seat) => new Set(scores.flatMap((_, other) => (ahead(other, seat) ? [`${won[other]} ${total[other]}`] : []))).size);
}

/** Dosyadaki oyuncu: oyun → [puan, maç, unvan]; `t` toplam unvanı, `s` son maçın günü. */
interface Saved {
  g: Partial<Record<GameKind, [number, number, TitleIndex]>>;
  t: TitleIndex;
  s: string;
}

export interface RatingsOptions {
  /** Puan dosyası; null ise yalnız bellekte (geliştirme, testler). */
  readonly file: string | null;
  readonly now?: () => number;
  readonly saveMs?: number;
}

/** Bir koltuk: kimlik yoksa yapay zekâ ya da kimliği bilinmeyen oyuncu. */
export type SeatResult = Omit<Entrant, "points" | "matches"> & { readonly bot: BotLevel | null };

const totalOf = (p: Saved): number => Object.values(p.g).reduce((sum, [points]) => sum + Math.max(0, Math.round(points) - START_POINTS), 0);

export class Ratings {
  private readonly players = new Map<string, Saved>();
  private readonly options: RatingsOptions;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Bugün aynı iki kişinin sayılan maçları. */
  private pairs = new Map<string, number>();
  private pairDay = "";
  /** Puanı değişen oyuncuya haber (lobi bağlantısı). */
  onChange: (id: string) => void = () => {};

  constructor(options: RatingsOptions) {
    this.options = options;
    this.load();
  }

  of(id: string): PublicRatings {
    const p = this.players.get(id);
    if (!p) return { total: 0, title: 0, games: {} };
    const games: Partial<Record<GameKind, GameRating>> = {};
    for (const kind of GAME_KINDS) if (p.g[kind]) games[kind] = this.game(id, kind);
    return { total: totalOf(p), title: p.t, games };
  }

  seat(id: string, kind: GameKind): SeatRating {
    const { total, title } = this.of(id);
    return { ...this.game(id, kind), total, totalTitle: title };
  }

  private game(id: string, kind: GameKind): GameRating {
    const [points, matches, title] = this.players.get(id)?.g[kind] ?? [START_POINTS, 0, 0];
    return { points: Math.round(points), matches, title };
  }

  /** Biten (ya da yarıda kalan) partiyi işler. Hiç kimseye sayılmadıysa null. */
  settle(kind: GameKind, seats: readonly SeatResult[]): (RatingChange | null)[] | null {
    const entrants = seats.map((s): Entrant => {
      const [points, matches] = (s.id !== null ? this.players.get(s.id)?.g[kind] : undefined) ?? [s.bot === null ? START_POINTS : BOT_POINTS[s.bot], 0];
      return { ...s, points, matches };
    });
    const day = new Date((this.options.now ?? Date.now)()).toISOString().slice(0, 10);
    if (day !== this.pairDay) {
      this.pairDay = day;
      this.pairs = new Map();
    }
    const pairKey = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`);
    const deltas = rate(entrants, GAME_SPEED[kind], (a, b) => repeatWeight(this.pairs.get(pairKey(a, b)) ?? 0));
    const met = new Set<string>();
    const changes = entrants.map((e, seat): RatingChange | null => {
      const delta = deltas[seat]!;
      if (e.id === null || delta === null) return null;
      entrants.forEach((o, other) => {
        if (o.id !== null && o.id !== e.id && o.team !== e.team && deltas[other] !== null) met.add(pairKey(e.id!, o.id));
      });
      const saved = this.players.get(e.id) ?? { g: {}, t: 0 as TitleIndex, s: "" };
      const [before, matches, was] = saved.g[kind] ?? [START_POINTS, 0, 0 as TitleIndex];
      const after = Math.max(MIN_POINTS, Math.round((before + delta) * 100) / 100);
      const title = titleFor(Math.round(after), GAME_STEPS, was);
      saved.g[kind] = [after, matches + 1, title];
      saved.t = titleFor(totalOf(saved), TOTAL_STEPS, saved.t);
      saved.s = day;
      this.players.set(e.id, saved);
      return { delta: Math.round(after) - Math.round(before), points: Math.round(after), title, was };
    });
    if (changes.every((c) => c === null)) return null;
    for (const key of met) this.pairs.set(key, (this.pairs.get(key) ?? 0) + 1);
    this.saveSoon();
    for (const e of entrants) if (e.id !== null) this.onChange(e.id);
    return changes;
  }

  /** Bekleyen yazmayı hemen yapar (sunucu kapanırken). */
  flush(): void {
    if (this.timer === null) return;
    clearTimeout(this.timer);
    this.timer = null;
    this.save();
  }

  private saveSoon(): void {
    if (this.options.file === null || this.timer !== null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.save();
    }, this.options.saveMs ?? 1_000);
  }

  private save(): void {
    const { file } = this.options;
    if (file === null) return;
    try {
      writeFileSync(`${file}.tmp`, JSON.stringify({ v: 1, players: Object.fromEntries(this.players) }), { mode: 0o600 });
      renameSync(`${file}.tmp`, file);
    } catch (error) {
      console.error("[puan] yazılamadı", error);
    }
  }

  private load(): void {
    const { file } = this.options;
    if (file === null || !existsSync(file)) return;
    try {
      const raw = JSON.parse(readFileSync(file, "utf8")) as { players: Record<string, Saved> };
      for (const [id, p] of Object.entries(raw.players)) this.players.set(id, p);
    } catch (error) {
      // Okunamayan dosyanın üstüne yazılmasın: elle kurtarılabilsin.
      console.error("[puan] okunamadı, kenara alındı", error);
      renameSync(file, `${file}.bozuk-${Date.now()}`);
    }
  }
}
