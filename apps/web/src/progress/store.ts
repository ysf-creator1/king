/**
 * Kademe ve rozet deposu. Maç sonuçlarını (yeni oyunlar `king.games.results`, King `king.stats`) izler:
 * yeni biten maçı birikime ekler, yeni rozet ya da kademe varsa kısa bir bildirim (`notice`) bırakır.
 * İlk açılışta eski sonuçlar sessizce işlenir (bildirim yok).
 */
import { baseLevel, type PlayLevel } from "@king/games";
import { createStore, type StoreApi } from "zustand/vanilla";
import type { CharacterId } from "../bots/characters";
import type { GameId } from "../games/catalog";
import { applyMatch, award, loadProgress, rankOf, saveProgress, type BadgeId, type Counter, type MatchRecord, type Progress, type RankId } from "./progress";

/** Maç sonucunun ilerlemeye giren kısmı (iki kaynakta ortak). */
export interface ResultLike {
  readonly game: GameId;
  readonly endedAt: number;
  readonly level: PlayLevel;
  readonly won: boolean;
  readonly abandoned?: boolean | undefined;
  readonly draw?: boolean | undefined;
  readonly cast?: readonly CharacterId[] | undefined;
  readonly beatBy?: readonly CharacterId[] | undefined;
}

export interface ProgressNotice {
  readonly id: number;
  readonly badges: readonly BadgeId[];
  readonly rank: { readonly game: GameId; readonly rank: RankId } | null;
}

export interface ProgressState {
  readonly progress: Progress;
  readonly notice: ProgressNotice | null;
  /** Yeni sonuçları işler (`source`: hangi listenin `seen` anı). */
  sync(source: "tables" | "king", results: readonly ResultLike[]): void;
  /** Rozet sayacı (çevrimiçi masa kurma, tepki gönderme). */
  count(counter: Counter): void;
  dismiss(): void;
}

export type ProgressStore = StoreApi<ProgressState>;

let noticeId = 0;

export function createProgressStore(deps: { storage?: Storage | undefined; now?: () => number } = {}): ProgressStore {
  const storage = deps.storage ?? globalThis.localStorage;
  const now = deps.now ?? Date.now;
  return createStore<ProgressState>()((set, get) => {
    const commit = (progress: Progress, badges: readonly BadgeId[], rank: ProgressNotice["rank"], silent: boolean) => {
      saveProgress(progress, storage);
      const notice = !silent && (badges.length > 0 || rank !== null) ? { id: ++noticeId, badges, rank } : get().notice;
      set({ progress, notice });
    };

    return {
      progress: loadProgress(storage),
      notice: null,

      sync(source, results) {
        const before = get().progress;
        const fresh = results.filter((r) => r.endedAt > before.seen[source]).sort((a, b) => a.endedAt - b.endedAt);
        // İlk açılışta (ya da ilk kez bu kaynakla) eski sonuçlar sessizce işlenir.
        const silent = !before.seeded[source];
        const seeded = { ...before.seeded, [source]: true };
        if (fresh.length === 0) {
          if (silent) commit({ ...before, seeded }, [], null, true);
          return;
        }
        let progress = before;
        let rank: ProgressNotice["rank"] = null;
        for (const r of fresh) {
          const old = rankOf(r.game, progress.games[r.game]).index;
          const match: MatchRecord = { game: r.game, level: baseLevel(r.level), won: r.won, abandoned: r.abandoned === true, draw: r.draw === true, endedAt: r.endedAt, cast: r.cast ?? [], beatBy: r.beatBy ?? [] };
          progress = applyMatch(progress, match);
          const info = rankOf(r.game, progress.games[r.game]);
          if (info.index > old) rank = { game: r.game, rank: info.rank };
        }
        progress = { ...progress, seen: { ...progress.seen, [source]: Math.max(...fresh.map((r) => r.endedAt)) }, seeded };
        const awarded = award(progress, silent ? Math.max(...fresh.map((r) => r.endedAt)) : now());
        commit(awarded.progress, awarded.fresh, rank, silent);
      },

      count(counter) {
        const p = get().progress;
        const awarded = award({ ...p, [counter]: p[counter] + 1 }, now());
        commit(awarded.progress, awarded.fresh, null, false);
      },

      dismiss() {
        set({ notice: null });
      },
    };
  });
}
