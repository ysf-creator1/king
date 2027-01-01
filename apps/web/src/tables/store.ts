/**
 * Yeni oyunların (`@king/games`) bilgisayara karşı masası. King'in deposundan ayrıdır: her oyunun
 * kendi yarım kalan kaydı, masa ayarları ve rakip seviyesi vardır (`king.games.*`).
 *
 * Ekran yalnız `view`i okur; tam durum (`table.state`) kayıt ve motor içindir.
 */
import { createRandom } from "@king/engine";
import { GAME_MODULES, IllegalMove, PLAY_LEVELS, baseLevel, decideAt, holdFactor, levelsOf, MODULE_IDS, normalizeRules, type BaseView, type GameModule, type PlayLevel, type ModuleId, type Rules } from "@king/games";
import { createStore, type StoreApi } from "zustand/vanilla";
import type { PauseKind } from "@king/protocol";
import type { Timing } from "../game/settings";
import { AUTO_NEXT_MS, PRESENT } from "../game/pause";
import { isStale } from "../game/unfinished";
import { recentQuestions } from "./recentQuestions";
import { CHARACTERS, castFor, isCharacterId, type CharacterId } from "../bots/characters";

export type AnyModule = GameModule<unknown, BaseView<Rules>, unknown, Rules>;
export const moduleOf = (id: ModuleId): AnyModule => GAME_MODULES[id] as unknown as AnyModule;
export const isModuleId = (id: string): id is ModuleId => (MODULE_IDS as readonly string[]).includes(id);

/** Oyuncu bilgisayara karşı hep 0. koltukta. */
export const HUMAN = 0;

export interface TableOptions {
  readonly players: number;
  readonly level: PlayLevel;
  readonly rules: Rules;
}

export interface LocalTable {
  readonly game: ModuleId;
  readonly state: unknown;
  readonly players: number;
  readonly level: PlayLevel;
  readonly savedAt: number;
  /** Oyuncu en az bir hamle yaptı: bırakırsa "yarım" yazılır. */
  readonly moved?: true;
  /** Rakip koltuklarındaki karakterler (1. koltuktan başlayarak); eski kayıtlarda yok. */
  readonly cast?: readonly CharacterId[];
}

export interface BotJob {
  readonly game: ModuleId;
  readonly view: unknown;
  readonly level: PlayLevel;
  readonly seed: number;
}
export type ModuleDecider = (job: BotJob) => Promise<unknown>;

export function decideJob({ game, view, level, seed }: BotJob): unknown {
  return decideAt(moduleOf(game), view as never, level, createRandom(seed));
}

/** Bilgisayara karşı biten bir maç (istatistik için; `king.games.results`). */
export interface ModuleResult {
  readonly game: ModuleId;
  readonly endedAt: number;
  readonly level: PlayLevel;
  readonly players: number;
  /** Birinciliği (eşitlik dahil) aldım mı. */
  readonly won: boolean;
  /** Bitmeden bırakıldı ("Yeni oyun" ya da "Oyunu bırak"): kayıp sayılır, ayrıca gösterilir. */
  readonly abandoned?: true;
  /** Kimse kazanamadı (satranç, dama): kayıp sayılmaz. */
  readonly draw?: true;
  /** Masadaki karakterler ve (kazanamadıysam) birinci olanlar: rozet ve karakter kartı için. */
  readonly cast?: readonly CharacterId[];
  readonly beatBy?: readonly CharacterId[];
}

/** En çok bu kadar sonuç saklanır (en eskiler düşer). */
export const MAX_RESULTS = 500;

export interface TablesState {
  readonly results: readonly ModuleResult[];
  readonly saved: Readonly<Partial<Record<ModuleId, LocalTable>>>;
  readonly options: Readonly<Record<ModuleId, TableOptions>>;
  /** Masada açık oyun. */
  readonly table: LocalTable | null;
  readonly view: BaseView<Rules> | null;
  /** Oyun durdurulduysa o an; masadan kalkınca silinir. */
  readonly pausedAt: number | null;
  /** Ara verildi ve oyun sürüyor: benim yerime de bot oynar. Kendi hamlem ya da "Masaya dön" bitirir. */
  readonly autoplay: boolean;

  setOptions(game: ModuleId, patch: Partial<TableOptions>): void;
  start(game: ModuleId): void;
  resume(game: ModuleId): void;
  act(move: unknown): void;
  nextRound(): void;
  /** Ara ver: oyunu durdur ya da yerime bot oynasın. */
  pauseGame(how: PauseKind): void;
  unpause(): void;
  takeOver(): void;
  /** Masadan kalk; oyun kayıtlı kalır. */
  leave(): void;
  /** Oyunu sil. */
  abandon(): void;
  /** Süresi dolan yarım oyunları siler (masada açık olana dokunmaz); sonuçlara yazılmaz. */
  dropStale(): void;
  /** Bir oyunun istatistiğini sil. */
  clearResults(game: ModuleId): void;
}

export type TablesStore = StoreApi<TablesState>;

export interface TablesDeps {
  readonly storage?: Storage | undefined;
  readonly timing: () => Timing;
  readonly decide?: ModuleDecider;
  readonly random?: () => number;
  readonly now?: () => number;
}

const SAVE_KEY = (id: ModuleId) => `king.games.${id}.table`;
const RESULTS_KEY = "king.games.results";
const OPTIONS_KEY = (id: ModuleId) => `king.games.${id}.options`;

const read = (storage: Storage | undefined, key: string): unknown => {
  try {
    return JSON.parse(storage?.getItem(key) ?? "null");
  } catch {
    return null;
  }
};
const write = (storage: Storage | undefined, key: string, value: unknown): void => {
  try {
    if (value === null) storage?.removeItem(key);
    else storage?.setItem(key, JSON.stringify(value));
  } catch {
    // Depolama kapalı ya da dolu: oyun sürer, yalnız kaydedilemez.
  }
};

function loadResults(storage: Storage | undefined): ModuleResult[] {
  const raw = read(storage, RESULTS_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.filter((r): r is ModuleResult => typeof r === "object" && r !== null && isModuleId((r as ModuleResult).game) && PLAY_LEVELS.includes((r as ModuleResult).level) && typeof (r as ModuleResult).won === "boolean");
}

/** Seçilmemişse bilgisayarın seviyesi: bütün oyunlarda Zor (kullanıcı isteği, 22.12.2026; önce Kolay, Pişti Zor). */
const DEFAULT_LEVEL: PlayLevel = "hard";
/** Eski varsayılanla (Kolay) kayıtlı seçenekler bir kez Zor'a çevrilir; sonradan seçilen Kolay korunur. */
const HARD_MARK = "king.games.hardDefault";

function migrateHardDefault(storage: Storage | undefined): void {
  try {
    if (!storage || storage.getItem(HARD_MARK) !== null) return;
    storage.setItem(HARD_MARK, "1");
    for (const id of MODULE_IDS) {
      const raw = read(storage, OPTIONS_KEY(id)) as Partial<TableOptions> | null;
      if (raw && raw.level === "easy") write(storage, OPTIONS_KEY(id), { ...raw, level: DEFAULT_LEVEL });
    }
  } catch {
    // Depolama kapalı: varsayılanlar kullanılır.
  }
}

function loadOptions(storage: Storage | undefined, id: ModuleId): TableOptions {
  const raw = (read(storage, OPTIONS_KEY(id)) ?? {}) as Partial<TableOptions>;
  const module = moduleOf(id);
  return {
    players: module.seats.includes(raw.players!) ? raw.players! : module.seats[0]!,
    level: levelsOf(moduleOf(id)).includes(raw.level!) ? raw.level! : DEFAULT_LEVEL,
    rules: normalizeRules(module.fields, raw.rules),
  };
}

/** Sözlük isteyen oyunda (`needsWords`) hamleden önce sözlük yüklenir; öbürlerinde beklemez. */
export async function wordsFor(game: ModuleId): Promise<void> {
  if (moduleOf(game).needsWords) await import("@king/games/words");
}

/** Gerçek zamanlı oyunda oyuncunun işi bitince (kelimeyi buldu ya da geçti) kalan botlar hızlı oynatılır. */
const FAST_FORWARD = 8;

/** Kayıt okunabiliyor mu: eski sürümün durumu görüş üretemiyorsa atılır; süresi dolan silinir. */
function loadTable(storage: Storage | undefined, id: ModuleId, now: number): LocalTable | null {
  let raw = read(storage, SAVE_KEY(id)) as LocalTable | null;
  if (raw === null || raw.game !== id || !PLAY_LEVELS.includes(raw.level)) return null;
  if (isStale(raw.savedAt, now)) {
    write(storage, SAVE_KEY(id), null);
    return null;
  }
  if (raw.cast !== undefined && !(Array.isArray(raw.cast) && raw.cast.every(isCharacterId))) {
    // Bozuk karakter listesi: masa sürer, adlar varsayılana döner.
    const { cast: _bad, ...rest } = raw;
    raw = rest;
  }
  try {
    const view = moduleOf(id).viewFor(raw.state, HUMAN);
    return view.phase === "over" ? null : raw;
  } catch {
    return null;
  }
}

export function createTablesStore(deps: TablesDeps): TablesStore {
  const storage = deps.storage ?? globalThis.localStorage;
  migrateHardDefault(storage);
  const random = deps.random ?? Math.random;
  const now = deps.now ?? Date.now;
  const decide: ModuleDecider = deps.decide ?? ((job) => Promise.resolve().then(() => decideJob(job)));
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** Masa her değiştiğinde artar; geç gelen bot kararı yok sayılır. */
  let step = 0;
  /** Gerçek zamanlı oyunda sürenin en son işlendiği an ve o andan beri geçerli hız. */
  let liveAt = 0;
  let liveRate = 1;

  return createStore<TablesState>()((set, get) => {
    const stop = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      step++;
    };

    const seed = () => Math.floor(random() * 2 ** 32) >>> 0;

    const addResult = (result: ModuleResult) => {
      const results = [...get().results, result].slice(-MAX_RESULTS);
      set({ results });
      write(storage, RESULTS_KEY, results);
    };

    /** Yarım masa bırakılıyorsa (oyuncu en az bir hamle yaptıysa) "yarım kaldı" diye yazılır. */
    const recordAbandoned = (game: ModuleId) => {
      const table = get().saved[game];
      if (table === undefined) return;
      if (!table.moved || moduleOf(game).phase(table.state) === "over") return;
      addResult({ game, endedAt: now(), level: table.level, players: table.players, won: false, abandoned: true, ...(table.cast ? { cast: table.cast } : {}) });
    };

    const put = (table: LocalTable, pause: number) => {
      const module = moduleOf(table.game);
      const over = module.phase(table.state) === "over";
      // Maç bu hamleyle bittiyse bir kez kaydedilir (bitmiş masa yeniden açılmaz: kaydı silinir).
      if (over && get().saved[table.game] !== undefined) {
        const winners = module.viewFor(table.state, HUMAN).winners ?? [];
        const won = winners.includes(HUMAN);
        const beatBy = won ? [] : winners.flatMap((seat) => (table.cast?.[seat - 1] ? [table.cast[seat - 1]!] : []));
        addResult({ game: table.game, endedAt: now(), level: table.level, players: table.players, won, ...(winners.length === 0 ? { draw: true as const } : {}), ...(table.cast ? { cast: table.cast, beatBy } : {}) });
      }
      const { [table.game]: _old, ...others } = get().saved;
      set({ table, view: module.viewFor(table.state, HUMAN), saved: over ? others : { ...others, [table.game]: table } });
      write(storage, SAVE_KEY(table.game), over ? null : table);
      schedule(pause);
    };

    /** Gerçek zamanlı oyunda son işlemden beri geçen süreyi duruma işler; öbür oyunlarda durum aynen döner. */
    const synced = (table: LocalTable): unknown => {
      const live = moduleOf(table.game).live;
      if (!live) return table.state;
      const t = now();
      const ms = Math.max(0, t - liveAt) * liveRate;
      liveAt = t;
      return live.advance(table.state, ms);
    };

    /** Gerçek zamanlı oyun: ya süre bir şey değiştirir ya da sıradaki bot hamlesini yapar. */
    const scheduleLive = (table: LocalTable, live: NonNullable<AnyModule["live"]>) => {
      const module = moduleOf(table.game);
      const acting = module.acting(table.state);
      liveAt = now();
      liveRate = acting.length === 0 || acting.includes(HUMAN) ? 1 : FAST_FORWARD;
      let wait = live.wakeIn(table.state);
      let bot: number | null = null;
      for (const seat of acting) {
        const ms = seat === HUMAN && !get().autoplay ? null : live.botIn(table.state, seat, baseLevel(table.level));
        if (ms !== null && (wait === null || ms <= wait)) [wait, bot] = [ms, seat];
      }
      if (wait === null) return;
      const mine = step;
      timer = setTimeout(() => {
        timer = null;
        const next: LocalTable = { ...table, state: synced(table) };
        if (bot === null || !module.acting(next.state).includes(bot)) return put(next, 0);
        const seat = bot;
        const job: BotJob = { game: table.game, view: module.viewFor(next.state, seat), level: table.level, seed: seed() };
        const decided = decide(job).catch(async () => {
          await wordsFor(job.game);
          return decideJob({ ...job, level: "easy" });
        });
        (module.needsWords ? wordsFor(job.game).then(() => decided) : decided)
          .then((move) => {
            if (mine !== step || get().table !== table) return;
            // Hesap sürerken geçen süre `apply` içinde işlenir: başlangıç, yukarıda işlenen andır.
            set({ table: next });
            apply(seat, move);
          });
      }, Math.ceil(wait / liveRate));
    };

    /** Sıra bottaysa kısa gecikmeyle oynatır. */
    const schedule = (pause: number) => {
      stop();
      const { table, pausedAt, autoplay } = get();
      if (table === null || pausedAt !== null) return;
      const module = moduleOf(table.game);
      if (autoplay && module.phase(table.state) === "roundOver") {
        timer = setTimeout(nextRound, AUTO_NEXT_MS);
        return;
      }
      if (module.live) return scheduleLive(table, module.live);
      const seat = module.acting(table.state).find((s) => s !== HUMAN || autoplay);
      if (module.acting(table.state).length === 0 || seat === undefined) return;
      const { botMin, botMax } = deps.timing();
      // Karakterin temposu: atak olan çabuk, temkinli olan ağır oynar.
      const character = table.cast?.[seat - 1];
      const pace = (module.pace ?? 1) * (character ? CHARACTERS[character].tempo : 1);
      const mine = step;
      timer = setTimeout(() => {
        timer = null;
        const job: BotJob = { game: table.game, view: module.viewFor(table.state, seat), level: table.level, seed: seed() };
        const decided = decide(job).catch(async () => {
          await wordsFor(job.game);
          return decideJob({ ...job, level: "easy" });
        });
        (module.needsWords ? wordsFor(job.game).then(() => decided) : decided)
          .then((move) => {
            if (mine === step && get().table === table) apply(seat, move);
          });
      }, pause + (botMin + random() * (botMax - botMin)) * pace);
    };

    const apply = (seat: number, move: unknown): void => {
      const { table } = get();
      if (table === null) return;
      const module = moduleOf(table.game);
      const base = synced(table);
      let state: unknown;
      try {
        state = module.apply(base, seat, move);
      } catch (error) {
        // Ekran yalnız geçerli hamle sunar; yine de yarış olursa hamle yok sayılır (gerçek zamanlıda süre yine işler).
        if (error instanceof IllegalMove) return module.live ? put({ ...table, state: base }, 0) : undefined;
        throw error;
      }
      put({ ...table, state, savedAt: now(), ...(seat === HUMAN ? { moved: true as const } : {}) }, holdFactor(module, table.state, state) * deps.timing().trickHold * (module.pace ?? 1));
    };

    const nextRound = () => {
      const { table } = get();
      if (table === null || moduleOf(table.game).phase(table.state) !== "roundOver") return;
      put({ ...table, state: moduleOf(table.game).next(table.state), savedAt: now() }, 0);
    };

    return {
      results: loadResults(storage),
      saved: Object.fromEntries(MODULE_IDS.flatMap((id) => {
        const table = loadTable(storage, id, now());
        return table === null ? [] : [[id, table]];
      })),
      options: Object.fromEntries(MODULE_IDS.map((id) => [id, loadOptions(storage, id)])) as Record<ModuleId, TableOptions>,
      table: null,
      view: null,
      ...PRESENT,

      setOptions(game, patch) {
        const next = { ...get().options[game], ...patch };
        set({ options: { ...get().options, [game]: next } });
        write(storage, OPTIONS_KEY(game), next);
      },

      start(game) {
        recordAbandoned(game);
        set(PRESENT);
        const { players, level, rules } = get().options[game];
        const gameSeed = seed();
        const cast = castFor(Array.from({ length: players - 1 }, () => baseLevel(level)), gameSeed);
        put({ game, players, level, cast, state: moduleOf(game).create(rules, players, gameSeed, recentQuestions(storage, now())), savedAt: now() }, 0);
      },

      resume(game) {
        const table = get().saved[game];
        set(PRESENT);
        if (table) put({ ...table, savedAt: now() }, 0);
      },

      act(move) {
        if (get().pausedAt !== null) return;
        set({ autoplay: false });
        apply(HUMAN, move);
      },

      nextRound() {
        set({ autoplay: false });
        nextRound();
      },

      pauseGame(how) {
        const { table, view, pausedAt } = get();
        if (table === null || view?.phase === "over" || pausedAt !== null) return;
        // Gerçek zamanlı oyunda o ana dek geçen süre işlenir; ara süresi hiç işlenmez.
        const state = synced(table);
        set(how === "stop" ? { pausedAt: now(), autoplay: false } : { autoplay: true });
        put({ ...table, state }, 0);
      },

      unpause() {
        const { table, pausedAt } = get();
        if (table === null || pausedAt === null) return;
        set({ pausedAt: null });
        liveAt = now();
        put({ ...table, savedAt: now() }, 0);
      },

      takeOver() {
        const { table, autoplay } = get();
        if (table === null || !autoplay) return;
        set({ autoplay: false });
        put({ ...table, state: synced(table) }, 0);
      },

      leave() {
        stop();
        set({ table: null, view: null, ...PRESENT });
      },

      clearResults(game) {
        const results = get().results.filter((r) => r.game !== game);
        set({ results });
        write(storage, RESULTS_KEY, results);
      },

      abandon() {
        const { table } = get();
        stop();
        if (table === null) return;
        recordAbandoned(table.game);
        const { [table.game]: _gone, ...others } = get().saved;
        write(storage, SAVE_KEY(table.game), null);
        set({ table: null, view: null, ...PRESENT, saved: others });
      },

      dropStale() {
        const { saved, table } = get();
        const stale = MODULE_IDS.filter((id) => saved[id] !== undefined && table?.game !== id && isStale(saved[id].savedAt, now()));
        if (stale.length === 0) return;
        for (const id of stale) write(storage, SAVE_KEY(id), null);
        set({ saved: Object.fromEntries(Object.entries(saved).filter(([id]) => !stale.includes(id as ModuleId))) });
      },
    };
  });
}

/** En son oynanan yarım oyun. */
export function latestSaved(saved: TablesState["saved"]): LocalTable | null {
  return Object.values(saved).reduce<LocalTable | null>((best, t) => (best === null || t.savedAt > best.savedAt ? t : best), null);
}
