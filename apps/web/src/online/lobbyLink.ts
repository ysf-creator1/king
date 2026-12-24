/**
 * Lobi deposunu uygulamaya bağlar:
 *  - ne zaman bağlı: sunucu ayarlıysa, "Çevrimiçi görün" açıksa ve internet varsa. İnternetsizken
 *    hiç denenmez (çevrimdışı bölümler ağa dokunmaz).
 *  - ad ve durum: takma ad (yoksa null → "Oyuncu-kod"), masada (bilgisayara karşı da) "playing", lobide "lobby".
 *  - teklif gönderme: odada değilsen oda kendiliğinden kurulur, lobiye girilince teklif gider.
 *  - teklif kabulü: davet edilen odaya katılınır.
 */
import { MAX_SEATS, cleanName, type GameKind, type InviteInfo, type LobbyPlayer, type PlayerStatus, type RoomInfo } from "@king/protocol";
import { selectedProfile } from "../game/ruleProfiles";
import type { GameStore, GameStoreState } from "../game/store";
import { strings } from "../i18n";
import { displayName, type LobbyStore } from "./lobby";
import { moduleOf, type TablesStore } from "../tables/store";
import type { CreateOptions, GameChoice, OnlineState, OnlineStore } from "./store";

export interface LobbyEnvironment {
  /** navigator.onLine */
  readonly isOnline: () => boolean;
  /** "online" / "offline" olaylarına abone olur; dönen işlev aboneliği bırakır. */
  readonly onNetworkChange: (listener: () => void) => () => void;
  /** Sekme ya da pencere öne gelince haber verir (bilgisayarda birden çok sekme). */
  readonly onFocus?: (listener: () => void) => () => void;
}

export const browserEnvironment: LobbyEnvironment = {
  isOnline: () => typeof navigator === "undefined" || navigator.onLine !== false,
  onNetworkChange(listener) {
    window.addEventListener("online", listener);
    window.addEventListener("offline", listener);
    return () => {
      window.removeEventListener("online", listener);
      window.removeEventListener("offline", listener);
    };
  },
  onFocus(listener) {
    const visible = () => {
      if (document.visibilityState === "visible") listener();
    };
    window.addEventListener("focus", listener);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("focus", listener);
      document.removeEventListener("visibilitychange", visible);
    };
  },
};

/** Masada süren bir oyun var mı: bilgisayara karşı ya da çevrimiçi. Davet kartı bu sırada açılmaz. */
export function isPlaying(game: GameStoreState, online: OnlineState): boolean {
  return statusOf(game, online) === "playing";
}

function statusOf(game: GameStoreState, online: OnlineState): PlayerStatus {
  if (game.session !== null && game.session.state.phase !== "gameOver") return "playing";
  // Yeni oyunların masası ("play"), üstünde Ayarlar açıkken de sürer.
  if (game.screen === "play" || game.screenStack.includes("play")) return "playing";
  if (online.session === null) return "idle";
  return (online.game ?? online.table) !== null && online.room?.phase === "playing" ? "playing" : "lobby";
}

/** Odaya hangi adla oturulur: takma ad, yoksa lobideki "Oyuncu-kod". */
export function seatName(online: OnlineState, lobby: LobbyStore): string {
  const me = lobby.getState().me;
  return cleanName(online.name) ?? (me ? displayName(me, strings.lobby.anonymous) : strings.lobby.anonymous);
}

/** Gönderilmeyi bekleyen teklifler (oda kurulurken); bağlantı başına bir liste. */
const queued = new WeakMap<LobbyStore, LobbyPlayer[]>();

function flushQueue(online: OnlineStore, lobby: LobbyStore): void {
  const list = queued.get(lobby);
  const { session, room } = online.getState();
  if (!list || list.length === 0 || session === null || room?.phase !== "lobby") return;
  for (const target of list.splice(0)) lobby.getState().invite(target, { code: session.code, token: session.token, game: room.game });
}

export function attachLobby(game: GameStore, online: OnlineStore, lobby: LobbyStore, env: LobbyEnvironment = browserEnvironment): () => void {
  const sync = () => {
    const settings = game.getState().settings;
    const o = online.getState();
    const profile = { name: cleanName(o.name), status: statusOf(game.getState(), o) };
    if (settings.showOnline && env.isOnline()) {
      // Bağlıysa yalnız ad/durum güncellenir.
      lobby.getState().start(profile);
    } else if (lobby.getState().status !== "off" || lobby.getState().problem !== null) {
      lobby.getState().stop();
    }
  };
  sync();
  const offGame = game.subscribe((next, prev) => {
    if (next.settings.showOnline !== prev.settings.showOnline || next.session !== prev.session || next.screen !== prev.screen) sync();
  });
  const offOnline = online.subscribe((next, prev) => {
    if (next.name !== prev.name || next.session !== prev.session || next.game !== prev.game || next.table !== prev.table || next.room?.phase !== prev.room?.phase) sync();
    // Odadan çıkıldı: o odanın davet sonuçları ("Kabul etti") listede kalmasın.
    if (prev.session !== null && next.session === null && next.saved === null) lobby.getState().clearOutgoing();
    flushQueue(online, lobby);
  });
  const offNet = env.onNetworkChange(sync);
  // Aynı cihaz başka sekmede bağlanınca bu sekme düşer ("replaced"); sekme öne gelince bağlantıyı geri alır.
  const offFocus =
    env.onFocus?.(() => {
      const settings = game.getState().settings;
      if (settings.showOnline && env.isOnline() && lobby.getState().problem === "replaced") lobby.getState().resume();
    }) ?? (() => {});
  return () => {
    offGame();
    offOnline();
    offNet();
    offFocus();
    lobby.getState().stop();
  };
}

/** Açık odada en çok kişi (Kelime Yarışı); koltuğu belli oyunlarda null. */
export const openMax = (kind: GameKind): number | null => (kind === "king" ? null : Math.min(MAX_SEATS, moduleOf(kind).open?.max ?? 0) || null);

/** Lobideki odaya daha kimse katılabilir mi. */
export const hasRoomLeft = (room: RoomInfo): boolean => room.seats.some((x) => x.kind === "empty") || room.seats.length < (openMax(room.game) ?? 0);

/** Oyunun cihazdaki masa ayarlarıyla kurulacak oda. */
export function gameChoice(kind: GameKind, game: GameStore, tables: TablesStore): GameChoice {
  if (kind === "king") return { game: "king", rules: selectedProfile(game.getState().ruleProfiles, strings.rules.classicName).rules };
  const { rules, players } = tables.getState().options[kind];
  return { game: kind, rules, players };
}

/** Davetle kurulan odanın oyun dışındaki seçenekleri. */
export type RoomExtras = Pick<CreateOptions, "botLevel" | "turnSeconds">;
export const DEFAULT_EXTRAS: RoomExtras = { botLevel: "medium", turnSeconds: 30 };

/**
 * "Davet et": lobideysen teklif hemen gider; değilsen `choice` oyunu için oda kurulur (`extras`: yapay
 * zekâ seviyesi, sıra süresi) ve lobiye girilince gider. Çevrimiçi bölüme geçilir.
 */
export function inviteToTable(target: LobbyPlayer, choice: GameChoice, game: GameStore, online: OnlineStore, lobby: LobbyStore, extras: RoomExtras = DEFAULT_EXTRAS): void {
  const list = queued.get(lobby) ?? [];
  queued.set(lobby, list);
  if (!list.some((p) => p.id === target.id)) list.push(target);
  const o = online.getState();
  if (o.session === null && o.status !== "connecting") {
    online.getState().create({ ...choice, name: seatName(o, lobby), ...extras });
  }
  flushQueue(online, lobby);
  if (game.getState().screen !== "online") game.getState().goTo("online");
}

/** Kabul edilirse süren bir çevrimiçi oyun bırakılır: önce sorulmalı. */
export function acceptLeavesGame(online: OnlineStore): boolean {
  const { session, room } = online.getState();
  return session !== null && room?.phase === "playing";
}

/**
 * Gelen teklifi kabul et: varsa odadan çıkılır ve davet edilen odaya katılınır. Bilgisayara karşı
 * oyun kayıtlı kalır (ana ekranda "Devam et").
 */
export function acceptInvite(invite: InviteInfo, game: GameStore, online: OnlineStore, lobby: LobbyStore): void {
  lobby.getState().reply(invite.id, true);
  const o = online.getState();
  if (o.session !== null) online.getState().leave();
  if (game.getState().session !== null) game.getState().leaveTable();
  online.getState().join(invite.room, seatName(online.getState(), lobby));
  game.getState().goTo("online");
}
