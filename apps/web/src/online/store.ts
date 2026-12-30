/**
 * Çevrimiçi oyun deposu (M7). Sunucu yetkilidir: burada oyun durumu yok, yalnız sunucunun
 * gönderdiği `PlayerView` var. Görüş "ben 0. koltuktayım" diye döndürülür (masa ekranı bunu bekler).
 *
 * Bağlantı koparsa kendiliğinden yeniden bağlanır ve koltuk jetonuyla (`resume`) aynı koltuğa
 * döner. Oda ve jeton localStorage'da (`king.online`): sayfa yenilenince ya da uygulama yeniden
 * açılınca oyuna dönülebilir.
 */
import type { CardId, ContractKind, PerSeat, PlayerView, Seat, Suit, TableRules } from "@king/engine";
import type { BaseView } from "@king/games";
import {
  GAME_VERSIONS,
  PROTOCOL_VERSION,
  parseServerMessage,
  rotateEvent,
  rotateSeat,
  rotateView,
  type BotLevel,
  type ClientMessage,
  type ErrorCode,
  type ModuleGameKind,
  type ModuleRules,
  type PauseKind,
  type ReactionId,
  type RoomInfo,
  type ServerMessage,
  type TurnSeconds,
  type WaitKind,
} from "@king/protocol";
import { createStore, type StoreApi } from "zustand/vanilla";
import type { HeldTrick, ScoreFlash } from "../game/store";
import { checkForUpdateNow } from "../pwa/update";
import { recentQuestions } from "../tables/recentQuestions";
import { deviceSecret } from "./device";
import { receiveRatings } from "./ratingStore";

/** Uygulama bundan uzun süre arka planda kaldıysa öne gelince bağlantı yenilenir. */
const RESUME_AFTER_HIDDEN_MS = 15_000;

/** Tarayıcı WebSocket'inin kullanılan kısmı (testte sahtesi verilir). */
export interface SocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number): void;
  onopen: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onclose: ((event: CloseEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
}

const OPEN = 1;

export type OnlineStatus = "idle" | "connecting" | "online" | "reconnecting";

/** Ekranda gösterilen sorun: sunucu hata kodları + istemci tarafı durumlar. */
export type OnlineProblem = ErrorCode | "noServer" | "unreachable" | "left" | "expired" | "replaced" | "error";

export interface OnlineGame {
  /** Döndürülmüş görüş: oyuncu 0. koltukta. */
  readonly view: PlayerView;
  /** Kararı beklenen koltuklar (göreli). */
  readonly pending: readonly Seat[];
  readonly wait: WaitKind | null;
  /** Karar süresinin dolacağı an (yerel saat), yoksa null. */
  readonly deadline: number | null;
}

/** King dışındaki oyunların masası: görüş döndürülmez, koltuklar mutlak (`view.me` oyuncudur). */
export interface OnlineModuleTable {
  readonly view: BaseView;
  readonly pending: readonly number[];
  readonly wait: "turn" | "ready" | null;
  readonly deadline: number | null;
}

/** Odadaki başka bir oyuncudan gelen sesli mesaj (`seat` mutlak). `id` her mesajda artar. */
export interface VoiceClip {
  readonly id: number;
  readonly seat: number;
  readonly audio: string;
  readonly mime: string;
  readonly ms: number;
}

/** Odadaki başka bir oyuncudan gelen tepki (`seat` mutlak). `id` her tepkide artar. */
export interface ReactionIn {
  readonly id: number;
  readonly seat: number;
  readonly r: ReactionId;
}

export interface OnlinePause {
  /** Mutlak koltuk. */
  readonly seat: number;
  readonly since: number;
  readonly skipAt: number;
}

export interface OnlineSession {
  readonly code: string;
  readonly token: string;
  /** Mutlak koltuk (sunucudaki). */
  readonly seat: number;
}

/** Kurulacak odanın oyunu ve masa ayarları. */
export type GameChoice =
  | { readonly game: "king"; readonly rules: TableRules }
  | { readonly game: ModuleGameKind; readonly rules: ModuleRules; readonly players: number };

export type CreateOptions = GameChoice & {
  readonly name: string;
  readonly botLevel: BotLevel;
  readonly turnSeconds: TurnSeconds;
};

export interface OnlineState {
  readonly status: OnlineStatus;
  readonly problem: OnlineProblem | null;
  readonly session: OnlineSession | null;
  /** Oda bilgisi (mutlak koltuklarla). */
  readonly room: RoomInfo | null;
  readonly game: OnlineGame | null;
  /** Yeni partinin başlayacağı an (yerel saat); rövanş kararlaşmadıysa null. */
  readonly rematchAt: number | null;
  /** Durdurulmuş oyun (yerel saatle): kim durdurdu, ne zaman, öbürleri ne zaman sürdürebilir. */
  readonly pause: OnlinePause | null;
  /** King dışında bir oyun oynanıyorsa masası. */
  readonly table: OnlineModuleTable | null;
  readonly heldTrick: HeldTrick | null;
  readonly flash: ScoreFlash | null;
  /** Kayıtlı oda (yeniden açılışta "odaya dön"). */
  readonly saved: SavedSession | null;
  /** Davet bağlantısından gelen oda kodu. */
  readonly inviteCode: string | null;
  /** Son kullanılan takma ad. */
  readonly name: string;
  /** Bu partinin başladığı an (paylaşım görseli için). */
  readonly startedAt: number;
  /** Son gelen sesli mesaj (çalınmak üzere; sesli sohbet bileşeni sıraya alır). */
  readonly voiceIn: VoiceClip | null;
  /** Son gelen tepki (masadaki tepki katmanı gösterir). */
  readonly reactIn: ReactionIn | null;
  /** Sunucu son sesli mesajı çok sık diye reddetti: her retle artar. */
  readonly voiceRejected: number;
  /** Oyunda hamle reddedildi (güncel masa yeniden istendi): her retle artar, masa kısa not gösterir. */
  readonly moveRejected: number;

  create(options: CreateOptions): void;
  join(code: string, name: string): void;
  /** Kayıtlı odaya döner. */
  resume(): void;
  start(): void;
  /** Oyun başlamadan boş koltuğa geçer. */
  sit(seat: number): void;
  playCard(card: CardId): void;
  selectContract(contract: ContractKind, trump: Suit | null): void;
  requestRedeal(): void;
  /** King dışındaki oyunların hamlesi. */
  move(move: unknown): void;
  keepHand(): void;
  ready(): void;
  /** Aynı masayla bir maç daha ister ya da isteği kabul eder; herkes isteyince parti başlar. */
  rematch(): void;
  /** Kurucu, oyun başlamadan bir oyuncuyu masadan çıkarır. */
  kick(seat: number): void;
  /** Süre aşımı yüzünden yerine yapay zekâ oynuyorsa masaya döner. */
  back(): void;
  /** Ara verir: oyun herkes için durur ya da yerine yapay zekâ oynar. */
  pauseGame(how: PauseKind): void;
  /** Durdurulan oyunu sürdürür. */
  unpause(): void;
  /** Bas-konuş sesli mesajı (base64 ses). */
  sendVoice(audio: string, mime: string, ms: number): void;
  /** Masada tepki (çıkartma, emoji, hazır laf). */
  sendReact(r: ReactionId): void;
  /** Odadan kesin çıkış (koltuk yapay zekâya kalır). */
  leave(): void;
  /** Bağlantıyı kapatır ama odadan çıkmaz (sonra `resume` ile dönülür). */
  suspend(): void;
  setInvite(code: string | null): void;
  /** Takma adı kaydeder (lobide ve sonraki odalarda görünür). */
  setName(name: string): void;
  clearProblem(): void;
}

export interface SavedSession extends OnlineSession {
  readonly name: string;
  readonly savedAt: number;
}

export type OnlineStore = StoreApi<OnlineState>;

export interface OnlineDeps {
  /** Sunucu adresi; null ise çevrimiçi bölüm kapalı ("noServer"). */
  readonly url: string | null;
  readonly createSocket?: (url: string) => SocketLike;
  readonly storage?: Storage;
  readonly now?: () => number;
  /** Tamamlanan elin yerde kalma süresi (ayarlardaki hıza göre). */
  readonly trickHoldMs?: () => number;
  /** Yeniden bağlanma beklemeleri (ms); sonuncusu tekrarlanır. */
  readonly retryDelays?: readonly number[];
}

const STORAGE_KEY = "king.online";
const NAME_KEY = "king.online.name";
/** Bundan eski kayıtlı oda gösterilmez (sunucu da boş odayı 10 dk sonra kapatır). */
const SAVED_TTL_MS = 6 * 60 * 60 * 1000;

function loadSaved(storage: Storage | undefined, now: number): SavedSession | null {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<SavedSession>;
    if (typeof v.code !== "string" || typeof v.token !== "string" || typeof v.seat !== "number" || typeof v.savedAt !== "number") return null;
    if (now - v.savedAt > SAVED_TTL_MS) return null;
    return { code: v.code, token: v.token, seat: v.seat, name: typeof v.name === "string" ? v.name : "", savedAt: v.savedAt };
  } catch {
    return null;
  }
}

export function createOnlineStore(deps: OnlineDeps): OnlineStore {
  const storage = deps.storage ?? globalThis.localStorage;
  const now = deps.now ?? Date.now;
  const createSocket = deps.createSocket ?? ((url: string) => new WebSocket(url) as SocketLike);
  const retryDelays = deps.retryDelays ?? [500, 1000, 2000, 4000, 8000];
  const holdMs = deps.trickHoldMs ?? (() => 1100);

  let socket: SocketLike | null = null;
  /** Bağlantı açılınca gönderilecek giriş mesajı (create / join / resume). */
  let entry: ClientMessage | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let holdTimer: ReturnType<typeof setTimeout> | null = null;
  let attempts = 0;
  let flashId = 0;
  let voiceId = 0;
  let reactId = 0;

  return createStore<OnlineState>()((set, get) => {
    const save = (session: SavedSession | null) => {
      try {
        if (session) storage?.setItem(STORAGE_KEY, JSON.stringify(session));
        else storage?.removeItem(STORAGE_KEY);
      } catch {
        // Kayıt yapılamasa da oyun sürer.
      }
      set({ saved: session });
    };

    const clearRetry = () => {
      if (retryTimer !== null) clearTimeout(retryTimer);
      retryTimer = null;
    };

    const dropSocket = () => {
      clearRetry();
      if (socket) {
        socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
        if (socket.readyState <= OPEN) socket.close(1000);
      }
      socket = null;
    };

    /** Oturum bitti (çıkıldı, oda kapandı, başka cihazdan açıldı): her şey temizlenir. */
    const endSession = (problem: OnlineProblem | null) => {
      dropSocket();
      entry = null;
      if (holdTimer !== null) clearTimeout(holdTimer);
      holdTimer = null;
      save(null);
      set({ status: "idle", session: null, room: null, rematchAt: null, pause: null, game: null, table: null, heldTrick: null, flash: null, voiceIn: null, reactIn: null, problem });
    };

    const send = (message: ClientMessage) => {
      if (socket?.readyState === OPEN) socket.send(JSON.stringify(message));
    };

    const open = (first: ClientMessage) => {
      if (deps.url === null) {
        set({ problem: "noServer" });
        return;
      }
      dropSocket();
      entry = first;
      let ws: SocketLike;
      try {
        ws = createSocket(deps.url);
      } catch {
        set({ status: "idle", problem: "unreachable" });
        return;
      }
      socket = ws;
      ws.onopen = () => {
        attempts = 0;
        if (entry) ws.send(JSON.stringify(entry));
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

    /** Bağlantı koptu: odadaysak yeniden dene, değilsek vazgeç. */
    const lost = () => {
      const session = get().session;
      if (session === null) {
        entry = null;
        set({ status: "idle", problem: get().problem ?? "unreachable" });
        return;
      }
      set({ status: "reconnecting" });
      const delay = retryDelays[Math.min(attempts, retryDelays.length - 1)]!;
      attempts++;
      clearRetry();
      retryTimer = setTimeout(() => {
        retryTimer = null;
        open({ type: "resume", v: PROTOCOL_VERSION, gv: GAME_VERSIONS, code: session.code, token: session.token });
      }, delay);
    };

    // Telefonun interneti gidince açık soket hemen kapanmaz (sunucu da geç fark eder): kopukluğu
    // oyuncunun kendi ekranında hemen göster ve yeniden bağlanmayı başlat.
    if (typeof window !== "undefined" && deps.url !== null) {
      window.addEventListener("offline", () => {
        if (socket === null || get().session === null) return;
        dropSocket();
        lost();
      });
      // Telefon cepteyken soket "açık" görünüp ölmüş olabilir (Wi-Fi'den mobil veriye geçiş, uzun
      // arka plan): uygulama bir süre sonra öne gelince bağlantı yenilenir, hamleler kaybolmaz.
      let hiddenAt: number | null = null;
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") {
          hiddenAt = now();
          return;
        }
        const away = hiddenAt === null ? 0 : now() - hiddenAt;
        hiddenAt = null;
        if (away < RESUME_AFTER_HIDDEN_MS || get().session === null || socket === null) return;
        dropSocket();
        lost();
      });
    }

    const onGame = (message: Extract<ServerMessage, { type: "game" }>) => {
      const session = get().session;
      if (!session) return;
      const offset = session.seat as Seat;
      const view = rotateView(message.view, offset);
      const events = message.events.map((e) => rotateEvent(e, offset));
      const prev = get().game;
      const won = events.find((e) => e.type === "trickWon");
      let { flash, heldTrick } = get();
      if (won?.type === "trickWon") {
        heldTrick = { plays: won.plays, winner: won.seat, trickIndex: won.trickIndex };
        if (prev && prev.view.handIndex === view.handIndex) {
          const deltas = view.handScores.map((v, i) => v - prev.view.handScores[i]!) as unknown as PerSeat<number>;
          if (deltas.some((d) => d !== 0)) flash = { id: ++flashId, deltas };
        }
        if (holdTimer !== null) clearTimeout(holdTimer);
        holdTimer = setTimeout(() => {
          holdTimer = null;
          set({ heldTrick: null });
        }, holdMs());
      } else if (events.some((e) => e.type === "handDealt")) {
        heldTrick = null;
      }
      const startedAt = view.history.length === 0 && view.handIndex === 0 && (prev === null || prev.view.history.length > 0) ? now() : get().startedAt;
      set({
        game: {
          view,
          pending: message.pending.map((s) => rotateSeat(s, offset)),
          wait: message.wait,
          deadline: message.timerMs === null ? null : now() + message.timerMs,
        },
        heldTrick,
        flash,
        startedAt,
      });
    };

    const pauseOf = (pause: RoomInfo["pause"]): OnlinePause | null => (pause === undefined ? null : { seat: pause.seat, since: now() - pause.ms, skipAt: now() + pause.skipMs });

    const receive = (message: ServerMessage) => {
      switch (message.type) {
        case "welcome": {
          const session = { code: message.code, token: message.token, seat: message.seat };
          // Yeniden bağlanınca sunucu tam görüşü yeniden gönderir.
          entry = { type: "resume", v: PROTOCOL_VERSION, gv: GAME_VERSIONS, code: message.code, token: message.token };
          set({ session, status: "online", problem: null, inviteCode: null });
          save({ ...session, name: get().name, savedAt: now() });
          return;
        }
        case "room":
          // Açık odada yeni maça kişi sayısı değişerek girilebilir: eski masa yeni koltuklarla çizilmesin.
          if (get().table !== null && message.room.game !== "king" && message.room.phase === "playing" && message.room.seats.length !== get().table!.view.players) set({ table: null });
          set({ room: message.room, rematchAt: message.room.rematchMs == null ? null : now() + message.room.rematchMs, pause: pauseOf(message.room.pause) });
          return;
        case "game":
          onGame(message);
          return;
        case "table":
          if (get().session === null) return;
          set({
            table: {
              view: message.view as unknown as BaseView,
              pending: message.pending,
              wait: message.wait,
              deadline: message.timerMs === null ? null : now() + message.timerMs,
            },
          });
          return;
        case "ratings":
          receiveRatings(message.ratings);
          return;
        case "voice":
          if (get().session === null) return;
          set({ voiceIn: { id: ++voiceId, seat: message.seat, audio: message.audio, mime: message.mime, ms: message.ms } });
          return;
        case "react":
          if (get().session === null) return;
          set({ reactIn: { id: ++reactId, seat: message.seat, r: message.r } });
          return;
        case "error":
          if (message.code === "voiceLimited") {
            set({ voiceRejected: get().voiceRejected + 1 });
            return;
          }
          // Odaya girerken gelen hata girişi bitirir; oyundaki "notAllowed" gibi hatalar yarış
          // sonucudur (görüş zaten güncel gelir) ve yok sayılır.
          if (get().session === null) {
            if (message.code === "version" || message.code === "gameVersion") checkForUpdateNow();
            dropSocket();
            entry = null;
            if (message.code === "badToken" || message.code === "notFound") save(null);
            set({ status: "idle", problem: message.code });
          } else if (message.code === "badToken" || message.code === "notFound") {
            endSession("expired");
          } else if (message.code === "version" || message.code === "rateLimited" || message.code === "gameVersion") {
            if (message.code !== "rateLimited") checkForUpdateNow();
            set({ problem: message.code });
          } else if (message.code === "notAllowed" && (get().table !== null || get().game !== null)) {
            // Hamle reddedildi (yarış ya da sürüm farkı): oyuncuya söylenir, güncel masa yeniden istenir.
            set({ moveRejected: get().moveRejected + 1 });
            send({ type: "sync" });
          }
          return;
        case "closed":
          endSession(message.reason);
          return;
      }
    };

    const savedName = (() => {
      try {
        return storage?.getItem(NAME_KEY) ?? "";
      } catch {
        return "";
      }
    })();

    const rememberName = (name: string) => {
      set({ name });
      try {
        storage?.setItem(NAME_KEY, name);
      } catch {
        // yok say
      }
    };

    const enter = (message: ClientMessage) => {
      set({ status: "connecting", problem: null, session: null, room: null, rematchAt: null, pause: null, game: null, table: null, heldTrick: null, flash: null });
      attempts = 0;
      open(message);
    };

    /** Yakında sorulan kelimeler: oda bunları yeniden sormasın. */
    const seen = () => {
      const list = recentQuestions(storage, now());
      return list.length > 0 ? { seen: list } : {};
    };

    return {
      status: "idle",
      problem: deps.url === null ? "noServer" : null,
      session: null,
      room: null,
      rematchAt: null,
      pause: null,
      game: null,
      table: null,
      heldTrick: null,
      flash: null,
      saved: loadSaved(storage, now()),
      inviteCode: null,
      name: savedName,
      startedAt: now(),
      voiceIn: null,
      reactIn: null,
      voiceRejected: 0,
      moveRejected: 0,

      create(options) {
        rememberName(options.name);
        enter({ type: "create", v: PROTOCOL_VERSION, gv: GAME_VERSIONS, ...options, ...seen(), player: deviceSecret(storage) });
      },

      join(code, name) {
        rememberName(name);
        enter({ type: "join", v: PROTOCOL_VERSION, gv: GAME_VERSIONS, code, name, ...seen(), player: deviceSecret(storage) });
      },

      resume() {
        const saved = get().saved;
        if (!saved) return;
        enter({ type: "resume", v: PROTOCOL_VERSION, gv: GAME_VERSIONS, code: saved.code, token: saved.token });
      },

      start: () => send({ type: "start" }),
      sit: (seat) => send({ type: "sit", seat }),
      playCard: (card) => send({ type: "playCard", card }),
      selectContract: (contract, trump) => send({ type: "selectContract", contract, trump }),
      requestRedeal: () => send({ type: "requestRedeal" }),
      keepHand: () => send({ type: "keepHand" }),
      move: (move) => send({ type: "move", move: move as Readonly<Record<string, unknown>> }),
      ready: () => send({ type: "ready" }),
      rematch: () => send({ type: "rematch" }),
      kick: (seat) => send({ type: "kick", seat }),
      back: () => send({ type: "back" }),
      pauseGame: (how) => send({ type: "pause", how }),
      unpause: () => send({ type: "unpause" }),
      sendVoice: (audio, mime, ms) => send({ type: "voice", audio, mime, ms }),
      sendReact: (r) => send({ type: "react", r }),

      leave() {
        send({ type: "leave" });
        endSession(null);
      },

      suspend() {
        dropSocket();
        entry = null;
        if (holdTimer !== null) clearTimeout(holdTimer);
        holdTimer = null;
        set({ status: "idle", session: null, room: null, rematchAt: null, pause: null, game: null, table: null, heldTrick: null, flash: null, voiceIn: null, reactIn: null, saved: loadSaved(storage, now()) });
      },

      setInvite(code) {
        set({ inviteCode: code });
      },

      setName(name) {
        rememberName(name);
      },

      clearProblem() {
        set({ problem: deps.url === null ? "noServer" : null });
      },
    };
  });
}
