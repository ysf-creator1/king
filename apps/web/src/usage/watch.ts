/**
 * Depoları izleyip kullanım olaylarını çıkarır (track.ts biriktirir ve gönderir). Oyun kodu olay bilmez: durum
 * değişikliklerine bakılır. Olaylar ve alanları rapor sayfasıyla eşleşir (apps/server/src/rapor.html):
 *
 * - `acilis`  uygulama açıldı: sürüm, ana ekrandan mı, ekran boyu, dil, ilk açılış mı, "Çevrimiçi görün"
 * - `ekran`   menü ekranı açıldı (s: ekran, g: oyun)
 * - `basla`   oyun başladı ya da yarım oyuna dönüldü (g, cevrimici, devam, seviye, kisi, bot, r_*: masa ayarları)
 * - `bitti`   oyun bitti (g, cevrimici, kazandi, sira, puan) · `birakti` bitmeden bırakıldı
 * - `oda`     çevrimiçi odaya girildi (g, kurucu)
 * - `sure`    masada geçen süre (g, cevrimici, sn): masadan kalkınca, oyun bitince ya da arka plana geçince
 * - `oturum`  uygulamanın açık kaldığı süre (sn), arka plana geçince
 * - `ayar`    ayar değişti (ayar, deger) · `tepki`, `ses`: masada tepki ve sesli mesaj · `hata_js` · `kurulum`
 */
import type { GameStore, GameStoreState } from "../game/store";
import type { OnlineState, OnlineStore } from "../online/store";
import type { TablesState, TablesStore } from "../tables/store";
import type { UsageData } from "./track";

export interface WatchDeps {
  readonly game: GameStore;
  readonly tables: TablesStore;
  readonly online: OnlineStore;
  readonly track: (tur: string, data?: UsageData) => void;
  readonly now: () => number;
}

/** Masa ekranında oynanan oyun ("okey", "online:okey"); masada değilse null. */
export function activityOf(game: GameStoreState, tables: TablesState, online: OnlineState): string | null {
  if (game.screen === "table" && game.session) return "king";
  if (game.screen === "play" && tables.table) return tables.table.game;
  if (game.screen === "online" && online.room?.phase === "playing") return `online:${online.room.game}`;
  return null;
}

const SKIP_SCREENS = new Set(["table", "play", "menu"]);

/** Masa ayarlarından en çok 8 düz değer (`r_mode`, `r_rounds`...). */
function rulesData(rules: Readonly<Record<string, unknown>> | undefined): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  let n = 0;
  for (const [k, v] of Object.entries(rules ?? {})) {
    if (n >= 8) break;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      out[`r_${k}`.slice(0, 16)] = v;
      n++;
    }
  }
  return out;
}

/** Sona yeni eklenen sonuç (listeler sona eklenir, eskiler baştan düşer; silme yeni sonuç sayılmaz). */
function newest<T extends { readonly endedAt: number }>(next: readonly T[], prev: readonly T[]): T | null {
  const last = next.at(-1);
  if (!last || last === prev.at(-1)) return null;
  return last.endedAt > (prev.at(-1)?.endedAt ?? -Infinity) ? last : null;
}

export function watchUsage({ game, tables, online, track, now }: WatchDeps): () => void {
  // ---- masada geçen süre ----
  let activity = activityOf(game.getState(), tables.getState(), online.getState());
  let since = now();
  const closeActivity = () => {
    if (activity === null) return;
    const sn = Math.round((now() - since) / 1000);
    if (sn >= 5) {
      const onlineGame = activity.startsWith("online:");
      track("sure", { g: onlineGame ? activity.slice(7) : activity, cevrimici: onlineGame, sn });
    }
  };
  const updateActivity = () => {
    const next = activityOf(game.getState(), tables.getState(), online.getState());
    if (next === activity) return;
    closeActivity();
    activity = next;
    since = now();
  };

  // ---- King (çevrimdışı) ve ekranlar ----
  const offGame = game.subscribe((next, prev) => {
    if (next.screen !== prev.screen && !SKIP_SCREENS.has(next.screen)) track("ekran", { s: next.screen, g: next.gameId });
    const session = next.session;
    if (session && session.id !== prev.session?.id) {
      const bots = Object.values(session.seats).filter((s) => s.kind === "bot");
      track("basla", { g: "king", cevrimici: false, devam: prev.saved?.id === session.id || session.state.handIndex > 0, seviye: bots[0]?.difficulty ?? undefined, kisi: 4, bot: bots.length });
    }
    const result = newest(next.stats.games, prev.stats.games);
    if (result) track("bitti", { g: "king", cevrimici: false, kazandi: result.won, sira: result.place, puan: result.score, el: result.hands.length });
    else {
      // Kayıtlı ya da masadaki oyun bitmeden kayboldu ("Oyunu bırak" ya da üstüne yeni oyun).
      const gone = prev.saved ?? prev.session;
      // Menüdeyken kaybolan kayıt süresi dolduğu için silinmiştir (`dropStale`): bırakma sayılmaz.
      if (gone && (prev.session || next.session) && gone.state.phase !== "gameOver" && next.saved?.id !== gone.id && next.session?.id !== gone.id) track("birakti", { g: "king", cevrimici: false });
    }
    if (next.settings !== prev.settings) {
      for (const [k, v] of Object.entries(next.settings)) {
        const old = (prev.settings as unknown as Record<string, unknown>)[k];
        if (v !== old && (typeof v === "string" || typeof v === "number" || typeof v === "boolean")) track("ayar", { ayar: k, deger: String(v) });
      }
    }
    updateActivity();
  });

  // ---- diğer oyunlar (çevrimdışı) ----
  const offTables = tables.subscribe((next, prev) => {
    const table = next.table;
    if (table && table !== prev.table && table.game !== prev.table?.game) {
      const resumed = prev.saved[table.game] !== undefined;
      track("basla", { g: table.game, cevrimici: false, devam: resumed, seviye: table.level, kisi: table.players, bot: table.players - 1, ...rulesData(next.options[table.game]?.rules) });
    }
    const result = newest(next.results, prev.results);
    if (result) track(result.abandoned ? "birakti" : "bitti", { g: result.game, cevrimici: false, kazandi: result.won, seviye: result.level, kisi: result.players });
    updateActivity();
  });

  // ---- çevrimiçi ----
  const offOnline = online.subscribe((next, prev) => {
    const room = next.room;
    if (room && room.code !== prev.room?.code) track("oda", { g: room.game, kurucu: next.session?.seat === room.host });
    if (room && room.phase === "playing" && prev.room?.phase !== "playing") {
      const seats = room.seats as readonly { kind: string }[];
      track("basla", { g: room.game, cevrimici: true, devam: false, seviye: room.botLevel, kisi: seats.filter((s) => s.kind === "human").length, bot: seats.filter((s) => s.kind === "bot").length, ...rulesData(room.rules as unknown as Record<string, unknown>) });
    }
    if (room && room.phase === "over" && prev.room?.phase === "playing") {
      const seat = next.session?.seat ?? -1;
      const won = room.series && prev.room.series ? (room.series[seat] ?? 0) > (prev.room.series[seat] ?? 0) : undefined;
      track("bitti", { g: room.game, cevrimici: true, kazandi: won });
    }
    if (!room && prev.room?.phase === "playing") track("birakti", { g: prev.room.game, cevrimici: true });
    updateActivity();
  });

  // ---- uygulamanın açık kaldığı süre ----
  let shownAt = now();
  const onVisibility = () => {
    if (document.visibilityState === "hidden") {
      closeActivity();
      since = now();
      const sn = Math.round((now() - shownAt) / 1000);
      if (sn >= 2) track("oturum", { sn });
    } else {
      shownAt = now();
      since = now();
    }
  };
  document.addEventListener("visibilitychange", onVisibility);

  return () => {
    offGame();
    offTables();
    offOnline();
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
