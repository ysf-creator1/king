/**
 * Bütün yeni oyunların ortak arayüzü (docs/OYUNHANE.md, Aşama 3). Masa ekranı, çevrimiçi oda ve
 * bot iş parçacığı oyunu yalnız bu arayüzden tanır; King kendi motorunda (`@king/engine`) kalır.
 *
 * - Durum (`S`) ve hamleler (`M`) düz JSON: kayda yazılır, ağdan gider.
 * - Oyuncuya ve yapay zekâya yalnız görüş (`V`) verilir. Görüşte başkasının eli, deste ya da
 *   rastgelelik durumu ASLA olmaz (`test/hidden.ts` her oyun için denetler).
 * - Görüş döndürülmez: koltuklar mutlak, `me` alanı bakan oyuncudur. Ekran yerleşimi için `relative`.
 */
import { nextRandom, shuffle } from "@king/engine";

export const LEVELS = ["easy", "medium", "hard"] as const;
export type Level = (typeof LEVELS)[number];
/** Oyuncunun seçebileceği seviyeler: Ekstra zor yalnız `expert` diyen oyunlarda (docs/AI.md). */
export const PLAY_LEVELS = [...LEVELS, "expert"] as const;
export type PlayLevel = (typeof PLAY_LEVELS)[number];
export const levelsOf = (module: { readonly expert?: unknown }): readonly PlayLevel[] => (module.expert ? PLAY_LEVELS : LEVELS);
/** Üç basamaklı karşılığı (karakterler, kademeler, Ekstra zoru olmayan oyunlar): Ekstra zor → Zor. */
export const baseLevel = (level: PlayLevel): Level => (level === "expert" ? "hard" : level);

/** `roundOver`: el bitti, puanlar görünüyor, `next` bekleniyor; `over`: oyun bitti. */
export type Phase = "play" | "roundOver" | "over";

/** Herkesin gördüğü son olaylar (ses, animasyon, "Ayşe okey attı" satırı). `id` sürekli artar. */
export interface GameEvent {
  readonly id: number;
  readonly type: string;
  readonly seat: number;
  /** Olayın taşı, kartı ya da sayısı (yalnız herkese açık bilgi). */
  readonly value?: string | number;
}

export interface RoundResult {
  /** Bu elde kim ne aldı. */
  readonly deltas: readonly number[];
  /** Eli bitiren / kazanan oyuncu; yoksa null (örn. taş bitti). */
  readonly winner: number | null;
  /** Ekrandaki açıklama satırları: `i18n` anahtarı ve sayılar. */
  readonly notes: readonly RoundNote[];
}

export interface RoundNote {
  readonly code: string;
  readonly seat?: number;
  readonly n?: number;
}

export interface BaseView<R = unknown> {
  readonly me: number;
  readonly players: number;
  readonly phase: Phase;
  /** Sırası gelen oyuncu; el bittiyse null. */
  readonly turn: number | null;
  /** Kaçıncı el (0'dan). */
  readonly round: number;
  readonly scores: readonly number[];
  readonly rules: R;
  readonly events: readonly GameEvent[];
  readonly result: RoundResult | null;
  /** Oyun bittiyse kazananlar. */
  readonly winners: readonly number[] | null;
}

/** Masa ayarları: hepsi ilkel değer. Alan listesi (`RuleField`) ayar ekranını ve doğrulamayı üretir. */
export type Rules = Readonly<Record<string, boolean | number | string>>;

export type RuleField<R = Rules> = (
  | { readonly key: keyof R & string; readonly kind: "toggle"; readonly fallback: boolean }
  | {
      readonly key: keyof R & string;
      readonly kind: "choice";
      readonly options: readonly (string | number)[];
      readonly fallback: string | number;
      /** Masa ayarlarına girmeden de seçilir: oyun sayfasında ve oda kurarken görünür. */
      readonly quick?: true;
      /** Bu seçenek seçilince öbür ayarların alacağı olağan değerler (oyuncu sonra değiştirebilir). */
      readonly implies?: Readonly<Record<string, Partial<Record<keyof R & string, boolean | number | string>>>>;
    }
  | {
      /** Birden çok seçenek: değer `MULTI_ALL` (hepsi) ya da virgülle ayrılmış seçilenler, `options` sırasıyla. */
      readonly key: keyof R & string;
      readonly kind: "multi";
      readonly options: readonly string[];
      readonly fallback: typeof MULTI_ALL;
      readonly quick?: true;
    }
  | {
      /** Serbest tam sayı (`min`–`max`); `presets` ayar ekranında hızlı seçenek olarak çıkar. */
      readonly key: keyof R & string;
      readonly kind: "number";
      readonly min: number;
      readonly max: number;
      readonly fallback: number;
      readonly presets?: readonly number[];
    }
) & {
  /** Ayar ekranında yalnız bu doğruysa görünür (ör. kural öbür ayarda anlamsızsa gizlenir). */
  readonly shown?: (rules: R) => boolean;
};

export interface GameModule<S = unknown, V extends BaseView<R> = BaseView<never>, M = unknown, R = Rules> {
  readonly id: string;
  /** Seçilebilen kişi sayıları; ilki varsayılan. */
  readonly seats: readonly number[];
  readonly fields: readonly RuleField<R>[];
  /** `recent`: bu oyunculara yakın saatlerde sorulanlar (`question` anahtarları), yeniden kullanılacaksa önce baştakiler. */
  create(rules: R, players: number, seed: number, recent?: readonly string[]): S;
  /** Şu an sorulan sorunun anahtarı (kelime oyunu): masa sahibi saklar, yeni oyunda `create`e verir. */
  question?(view: V): string;
  /** Çevrimiçinde açık oda: koltuk sayısı baştan belli değildir, gelen eklenir. */
  readonly open?: OpenRoom<S, M>;
  /** Kararı beklenen koltuklar; el ya da oyun bittiyse boş. */
  acting(state: S): readonly number[];
  /** Hamleyi uygular; geçersizse `IllegalMove` atar. Girdi değişmez. */
  apply(state: S, seat: number, move: M): S;
  /** El bittiyse sonraki eli dağıtır. */
  next(state: S): S;
  phase(state: S): Phase;
  /** Hamleden sonra masa kısa süre dursun mu (tamamlanan el yerde görünsün diye). Sayı: olağan beklemenin katı. */
  holds?(before: S, after: S): boolean | number;
  /** Bu kurallarla karşılıklı oturanlar eş mi (çevrimiçi lobide eş seçmek için). Yoksa herkes kendi adına. */
  partnered?(rules: R, players: number): boolean;
  /** Botların düşünme ve masanın bekleme süresi kaç kat (1 = olağan): gözle izlenmesi gereken oyunlar için. */
  readonly pace?: number;
  viewFor(state: S, seat: number): V;
  /** Ağdan ya da kayıttan gelen hamle; biçimi bozuksa null. */
  parseMove(raw: unknown): M | null;
  /** Sözlük gerekir (`@king/games/words`): yüklenmeden hamle uygulanmaz ve yapay zekâ çalışmaz. */
  readonly needsWords?: boolean;
  /** Gerçek zamanlı oyun (kelime yarışı): süreyi masa sahibi ilerletir. Yoksa oyun sıra sıra oynanır. */
  readonly live?: LiveClock<S>;
  /** Yapay zekâ: yalnız görüşe bakar. Her zaman geçerli bir hamle döner. */
  decide(view: V, level: Level, random: () => number): M;
  /** Dördüncü seviye (Ekstra zor); yoksa o seviyede Zor oynar. Çağıranlar `decideAt` kullanır. */
  expert?(view: V, random: () => number): M;
}

/** Seçilen seviyede yapay zekânın hamlesi. */
export const decideAt = <V extends BaseView<never>, M>(module: Pick<GameModule<never, V, M>, "decide" | "expert">, view: V, level: PlayLevel, random: () => number): M =>
  level === "expert" && module.expert ? module.expert(view, random) : module.decide(view, baseLevel(level), random);

/** Açık oda: boş koltuk görünmez, yapay zekâ yalnız tek başına kalana rakip olur. */
export interface OpenRoom<S, M> {
  /** En çok kaç kişi. */
  readonly max: number;
  /** Masada olmayan oyuncunun hamlesi (yapay zekâ onun adına yarışmaz). */
  sitOut(state: S): M;
}

/**
 * Gerçek zamanlı oyunun saati. Motor saf kalır: süreyi masa sahibi (cihaz ya da sunucu) ölçer ve `advance` ile
 * verir; masadan kalkılınca süre ilerlemez. Süreler milisaniye.
 */
export interface LiveClock<S> {
  /** Aradan geçen süreyi işler; süre dolduysa durum değişir. */
  advance(state: S, ms: number): S;
  /** Hamle gelmezse durumun kendiliğinden değişmesine (süre, ipucu) kalan; yoksa null. */
  wakeIn(state: S): number | null;
  /** Bu koltuktaki botun hamlesine kalan; hamle yapmayacaksa null. */
  botIn(state: S, seat: number, level: Level): number | null;
  /** Aşama: değişince haber herkese aynı anda gider. Aynı aşamadaki değişiklik kalabalıkta toplu gönderilebilir. */
  stage(state: S): string;
}

/** Hamleden sonraki bekleme katı: 0 beklemez, 1 olağan (`holds` true). */
export function holdFactor<S>(module: Pick<GameModule<S>, "holds">, before: S, after: S): number {
  const hold = module.holds?.(before, after) ?? false;
  return typeof hold === "number" ? hold : hold ? 1 : 0;
}

export class IllegalMove extends Error {
  readonly code: string;
  constructor(code: string) {
    super(`Geçersiz hamle: ${code}`);
    this.code = code;
  }
}

/** `multi` ayarda hepsi seçili (varsayılan). */
export const MULTI_ALL = "all";
/** `multi` ayarın değeri → seçilenler; hepsi seçiliyse boş. */
export const multiPicked = (value: unknown): string[] => (typeof value !== "string" || value === MULTI_ALL ? [] : value.split(","));
/** Seçilenler → değer. Hiçbiri ya da hepsi seçiliyse `MULTI_ALL`. */
export function multiValue(options: readonly string[], picked: readonly string[]): string {
  const list = options.filter((o) => picked.includes(o));
  return list.length === 0 || list.length === options.length ? MULTI_ALL : list.join(",");
}

export function defaultRules<R>(fields: readonly RuleField<R>[]): R {
  return Object.fromEntries(fields.map((f) => [f.key, f.fallback])) as R;
}

/** Bilinmeyen alanları atar, eksik ya da geçersiz alanda varsayılana döner (kayıt ve profil için). */
export function normalizeRules<R>(fields: readonly RuleField<R>[], raw: unknown): R {
  const source = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(
    fields.map((f) => {
      const value = source[f.key];
      const ok =
        f.kind === "toggle"
          ? typeof value === "boolean"
          : f.kind === "number"
            ? Number.isInteger(value) && (value as number) >= f.min && (value as number) <= f.max
            : f.kind === "multi"
              ? value === MULTI_ALL || (typeof value === "string" && value === multiValue(f.options, multiPicked(value)))
              : f.options.includes(value as string | number);
      return [f.key, ok ? value : f.fallback];
    }),
  ) as R;
}

/** Ağdan gelen kurallar: bir alan bile eksik ya da geçersizse null. */
export function parseRules<R>(fields: readonly RuleField<R>[], raw: unknown): R | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const rules = normalizeRules(fields, raw) as Record<string, unknown>;
  return fields.every((f) => rules[f.key] === source[f.key]) ? (rules as R) : null;
}

// ---------------------------------------------------------------- durum yardımcıları

/** Rastgelelik durumunu taşıyan oyun durumu. Görüşe asla konmaz. */
export interface WithRandom {
  rng: number;
}

export function shuffled<T>(state: WithRandom, items: readonly T[]): T[] {
  const [out, next] = shuffle(items, state.rng);
  state.rng = next;
  return out;
}

/** [0, n) aralığında tam sayı. */
export function randomInt(state: WithRandom, n: number): number {
  const [value, next] = nextRandom(state.rng);
  state.rng = next;
  return Math.floor(value * n);
}

/** [0, 1) aralığında sayı. */
export function nextLuck(state: WithRandom): number {
  const [value, next] = nextRandom(state.rng);
  state.rng = next;
  return value;
}

const MAX_EVENTS = 12;

export interface WithEvents {
  events: GameEvent[];
  eventId: number;
}

export function emit(state: WithEvents, type: string, seat: number, value?: string | number): void {
  const event: GameEvent = { id: ++state.eventId, type, seat, ...(value === undefined ? {} : { value }) };
  state.events = [...state.events, event].slice(-MAX_EVENTS);
}

/** Durum düz JSON olduğu için derin kopya. Motorlar kopyayı değiştirir, girdi aynı kalır. */
export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Bakan oyuncuya göre koltuk: 0 ben, 1 sağım (sıradaki), ... */
export function relative(view: { readonly me: number; readonly players: number }, seat: number): number {
  return (seat - view.me + view.players) % view.players;
}

export function absolute(view: { readonly me: number; readonly players: number }, position: number): number {
  return (view.me + position) % view.players;
}

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export const isIndex = (v: unknown, below: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < below;

/** En iyisi(leri): `best` en büyük ya da en küçük puan. */
export function leaders(scores: readonly number[], lowWins = false): number[] {
  const best = lowWins ? Math.min(...scores) : Math.max(...scores);
  return scores.flatMap((s, i) => (s === best ? [i] : []));
}

export function pickRandom<T>(items: readonly T[], random: () => number): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))]!;
}
