/**
 * Lobi deposu: kimler çevrimiçi ve oyun teklifleri (SPEC §11 "Lobi"). Oyun odası bağlantısından
 * ayrı, kendi WebSocket'i olan hafif bir bağlantıdır; uygulama açıkken (internet varsa ve
 * "Çevrimiçi görün" açıksa) `lobbyLink.ts` başlatır.
 *
 * Kimlik: cihazda bir kez üretilen gizli anahtar (`king.lobby.secret`). Sunucu bundan herkese
 * görünen oyuncu kodunu türetir; ad yoksa ekranda "Oyuncu-48213" görünür.
 */
import {
  type GameKind,
  PROTOCOL_VERSION,
  parseServerMessage,
  type ErrorCode,
  type InviteInfo,
  type InviteResult,
  type LobbyClientMessage,
  type LobbyPlayer,
  type PlayerStatus,
  type ServerMessage,
} from "@king/protocol";
import { createStore, type StoreApi } from "zustand/vanilla";
import type { SocketLike } from "./store";
import { checkForUpdateNow } from "../pwa/update";
import { adoptSecret, deviceSecret } from "./device";
import { receiveRatings } from "./ratingStore";

const OPEN = 1;

export type LobbyStatus = "off" | "connecting" | "on";

export interface LobbyProfile {
  readonly name: string | null;
  readonly status: PlayerStatus;
}

export interface IncomingInvite {
  readonly invite: InviteInfo;
  /** Yerel saatle düşme anı. */
  readonly expiresAt: number;
}

/** Gönderilen teklifin durumu: `sending` sunucu onayı bekliyor; `pending` karşı tarafın yanıtı bekleniyor. */
export type OutgoingState = "sending" | "pending" | InviteResult | ErrorCode;

export interface OutgoingInvite {
  readonly id: string | null;
  readonly to: LobbyPlayer;
  readonly state: OutgoingState;
}

export interface LobbyState {
  readonly status: LobbyStatus;
  readonly me: LobbyPlayer | null;
  /** Çevrimiçi oyuncu sayısı (kendin dahil); bağlı değilken null. */
  readonly count: number | null;
  /** İzlenirken oyuncu listesi (kendin hariç). */
  readonly players: readonly LobbyPlayer[] | null;
  readonly incoming: readonly IncomingInvite[];
  readonly outgoing: readonly OutgoingInvite[];
  /** Ekranda bir kez gösterilmiş davetler: kartları yeniden açılmaz, davet kutusunda beklerler. */
  readonly seen: readonly string[];
  /** Bağlantıyı bitiren sorun: başka sekmede açıldı ya da sürüm eski. */
  readonly problem: "replaced" | "version" | null;
  /** Puanı başka telefona taşımak için alınan kod ve düşme anı (yerel saat). */
  readonly carry: { readonly code: string; readonly expiresAt: number } | null;
  /** Girilen taşıma kodunun durumu. */
  readonly claim: "idle" | "sending" | "done" | "notFound" | "tooMany";

  start(profile: LobbyProfile): void;
  stop(): void;
  /** Başka sekmeye geçen bağlantıyı bu sekmeye geri alır (son profille). */
  resume(): void;
  setProfile(profile: LobbyProfile): void;
  watch(on: boolean): void;
  /** Gönderenin oturduğu odaya çağrı (oda kodu + koltuk jetonu). */
  invite(to: LobbyPlayer, room: { readonly code: string; readonly token: string; readonly game: GameKind }): void;
  reply(inviteId: string, accept: boolean): void;
  cancel(inviteId: string): void;
  clearOutgoing(): void;
  markSeen(inviteIds: readonly string[]): void;
  /** Taşıma kodu ister (`carry`). */
  askCarry(): void;
  /** Başka telefonun taşıma kodunu girer; doğruysa bu cihaz o oyuncu olur. */
  claimCode(code: string): void;
  /** Taşıma paneli kapandı. */
  endCarry(): void;
}

export type LobbyStore = StoreApi<LobbyState>;

export interface LobbyDeps {
  readonly url: string | null;
  readonly createSocket?: (url: string) => SocketLike;
  readonly storage?: Storage;
  readonly now?: () => number;
  readonly retryDelays?: readonly number[];
  readonly randomBytes?: (n: number) => Uint8Array;
}

/** Ekranda gösterilen ad: takma ad, yoksa "Oyuncu-kod". */
export function displayName(player: Pick<LobbyPlayer, "name" | "code">, fallback: string): string {
  return player.name ?? `${fallback}-${player.code}`;
}

export function createLobbyStore(deps: LobbyDeps): LobbyStore {
  const storage = deps.storage ?? globalThis.localStorage;
  const now = deps.now ?? Date.now;
  const createSocket = deps.createSocket ?? ((url: string) => new WebSocket(url) as SocketLike);
  const retryDelays = deps.retryDelays ?? [1000, 2000, 5000, 10_000, 30_000];

  let socket: SocketLike | null = null;
  let running = false;
  let profile: LobbyProfile = { name: null, status: "idle" };
  let watching = false;
  let attempts = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  const expiryTimers = new Map<string, ReturnType<typeof setTimeout>>();

  return createStore<LobbyState>()((set, get) => {
    const send = (message: LobbyClientMessage) => {
      if (socket?.readyState === OPEN) socket.send(JSON.stringify(message));
    };

    const clearRetry = () => {
      if (retryTimer !== null) clearTimeout(retryTimer);
      retryTimer = null;
    };

    const dropIncoming = (id: string) => {
      const timer = expiryTimers.get(id);
      if (timer !== undefined) clearTimeout(timer);
      expiryTimers.delete(id);
      set({ incoming: get().incoming.filter((i) => i.invite.id !== id) });
    };

    const resetSession = () => {
      for (const timer of expiryTimers.values()) clearTimeout(timer);
      expiryTimers.clear();
      // Gönderilenler geçici olarak düşer; sunucu yeniden bağlanınca sürenleri `inviteSent` ile bildirir.
      set({
        ...(get().claim === "sending" ? { claim: "idle" as const } : {}),
        me: null,
        count: null,
        players: null,
        incoming: [],
        outgoing: get().outgoing.map((o) => (o.state === "sending" || o.state === "pending" ? { ...o, state: "gone" } : o)),
      });
    };

    const dropSocket = () => {
      clearRetry();
      if (socket) {
        socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
        if (socket.readyState <= OPEN) socket.close(1000);
      }
      socket = null;
    };

    const setOutgoing = (match: (o: OutgoingInvite) => boolean, patch: Partial<OutgoingInvite>) => {
      let done = false;
      set({
        outgoing: get().outgoing.map((o) => {
          if (done || !match(o)) return o;
          done = true;
          return { ...o, ...patch };
        }),
      });
    };

    const receive = (message: ServerMessage) => {
      switch (message.type) {
        case "lobbyWelcome":
          attempts = 0;
          set({ status: "on", me: message.me, problem: null });
          if (watching) send({ type: "watch", on: true });
          return;
        case "lobbyCount":
          set({ count: message.count });
          return;
        case "lobbyPlayers":
          set({ count: message.count, players: watching ? message.players : null });
          return;
        case "invited": {
          const { invite } = message;
          if (get().incoming.some((i) => i.invite.id === invite.id)) return;
          expiryTimers.set(
            invite.id,
            setTimeout(() => dropIncoming(invite.id), invite.ttlMs),
          );
          set({ incoming: [...get().incoming, { invite, expiresAt: now() + invite.ttlMs }] });
          return;
        }
        case "inviteGone":
          dropIncoming(message.invite);
          return;
        case "inviteSent":
          // Bağlantı kopup yenilenince sunucu süren davetleri yeniden bildirir: kimlik aynıdır.
          setOutgoing((o) => o.id === message.invite || (o.state === "sending" && o.to.id === message.to.id), { id: message.invite, state: "pending" });
          return;
        case "inviteResult":
          setOutgoing((o) => o.id === message.invite, { state: message.result });
          return;
        case "ratings":
          receiveRatings(message.ratings);
          return;
        case "carryCode":
          set({ carry: { code: message.code, expiresAt: now() + message.ttlMs } });
          return;
        case "claimed":
          adoptSecret(message.secret, storage);
          set({ claim: "done" });
          // Yeni kimlikle yeniden bağlanılır; puanlar ardından gelir.
          resetSession();
          connect();
          return;
        case "claimFailed":
          set({ claim: message.reason });
          return;
        case "error":
          if (message.code === "version") {
            // Yeni sürümü hemen iste: ana ekranda boştayken kendiliğinden yüklenir.
            checkForUpdateNow();
            running = false;
            dropSocket();
            resetSession();
            set({ status: "off", problem: "version" });
            return;
          }
          // Teklif hataları sırayla gelir: en eski "gönderiliyor" teklifine yazılır.
          setOutgoing((o) => o.state === "sending", { state: message.code });
          return;
        case "closed":
          if (message.reason === "replaced") {
            running = false;
            dropSocket();
            resetSession();
            set({ status: "off", problem: "replaced" });
          }
          return;
        default:
          return;
      }
    };

    const connect = () => {
      if (!running || deps.url === null) return;
      dropSocket();
      set({ status: "connecting" });
      let ws: SocketLike;
      try {
        ws = createSocket(deps.url);
      } catch {
        lost();
        return;
      }
      socket = ws;
      ws.onopen = () => {
        ws.send(JSON.stringify({ type: "hello", v: PROTOCOL_VERSION, secret: deviceSecret(storage, deps.randomBytes), name: profile.name, status: profile.status } satisfies LobbyClientMessage));
      };
      ws.onmessage = (event) => {
        const message = parseServerMessage(event.data);
        if (message) receive(message);
      };
      ws.onclose = () => {
        if (socket !== ws) return;
        socket = null;
        lost();
      };
      ws.onerror = () => {
        // Ardından close gelir.
      };
    };

    const lost = () => {
      resetSession();
      if (!running) {
        set({ status: "off" });
        return;
      }
      set({ status: "connecting" });
      const delay = retryDelays[Math.min(attempts, retryDelays.length - 1)]!;
      attempts++;
      clearRetry();
      retryTimer = setTimeout(() => {
        retryTimer = null;
        connect();
      }, delay);
    };

    return {
      status: "off",
      me: null,
      count: null,
      players: null,
      incoming: [],
      outgoing: [],
      seen: [],
      problem: null,
      carry: null,
      claim: "idle",

      start(next) {
        if (running) {
          get().setProfile(next);
          return;
        }
        profile = next;
        if (deps.url === null) return;
        running = true;
        attempts = 0;
        connect();
      },

      resume() {
        if (running || get().problem !== "replaced" || deps.url === null) return;
        running = true;
        attempts = 0;
        connect();
      },

      stop() {
        running = false;
        dropSocket();
        resetSession();
        // Kapatan kullanıcı ya da internet: eski sorun ("başka sekmede") ana ekranda kalmasın.
        set({ status: "off", problem: null });
      },

      setProfile(next) {
        if (next.name === profile.name && next.status === profile.status) return;
        profile = next;
        const me = get().me;
        if (me) set({ me: { ...me, name: next.name, status: next.status } });
        send({ type: "profile", name: next.name, status: next.status });
      },

      watch(on) {
        watching = on;
        if (!on) set({ players: null });
        send({ type: "watch", on });
      },

      invite(to, room) {
        // Aynı kişiye önceki sonuç ekrandan kalkar; yeni teklif onun yerine geçer.
        set({ outgoing: [...get().outgoing.filter((o) => o.to.id !== to.id), { id: null, to, state: "sending" }] });
        if (socket?.readyState !== OPEN) {
          setOutgoing((o) => o.to.id === to.id && o.state === "sending", { state: "gone" });
          return;
        }
        send({ type: "invite", to: to.id, game: room.game, room: room.code, token: room.token });
      },

      reply(inviteId, accept) {
        send({ type: "inviteReply", invite: inviteId, accept });
        dropIncoming(inviteId);
      },

      cancel(inviteId) {
        send({ type: "inviteCancel", invite: inviteId });
      },

      clearOutgoing() {
        set({ outgoing: [] });
      },

      askCarry() {
        send({ type: "carry", secret: deviceSecret(storage, deps.randomBytes) });
      },

      claimCode(code) {
        set({ claim: "sending" });
        send({ type: "claim", code });
      },

      endCarry() {
        set({ carry: null, claim: "idle" });
      },

      markSeen(inviteIds) {
        const seen = get().seen;
        const fresh = inviteIds.filter((id) => !seen.includes(id));
        if (fresh.length > 0) set({ seen: [...seen, ...fresh].slice(-50) });
      },
    };
  });
}
