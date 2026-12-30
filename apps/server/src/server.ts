/**
 * HTTP + WebSocket sunucusu. `GET /health` → "ok"; `GET /status` → oda sayıları (yayın betiği süren oyunu
 * kesmesin diye bakar; Caddy dışarı açmaz); WebSocket yolu `/ws`; kullanım kayıtları `/api/...` (usage.ts).
 * Güvenlik: mesaj boyu sınırı (sesli mesaj ayrı, daha büyük), şema doğrulaması (`@king/protocol`), bağlantı başına hız sınırı,
 * izinli kaynaklar (Origin), ölü bağlantıların ping ile ayıklanması.
 */
import { randomBytes, randomInt } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { LOBBY_CLIENT_TYPES, MAX_VOICE_MESSAGE_BYTES, parseClientMessage, type LobbyClientMessage, type ServerMessage } from "@king/protocol";
import { WebSocket, WebSocketServer } from "ws";
import type { BotDecider } from "./bots.js";
import { Lobby } from "./lobby.js";
import type { Conn, RoomTiming } from "./baseRoom.js";
import { Ratings } from "./ratings.js";
import { RoomManager } from "./rooms.js";
import { createFeedback, type Feedback, type FeedbackOptions } from "./feedback.js";
import { createUsage, type Usage, type UsageOptions } from "./usage.js";

export interface ServerOptions {
  readonly port: number;
  readonly host?: string;
  readonly decide: BotDecider;
  /** İzinli tarayıcı kaynakları (örn. https://ysf-creator1.github.io). Boşsa hepsi. */
  readonly allowedOrigins?: readonly string[];
  readonly maxRooms?: number;
  readonly maxConnections?: number;
  /** Bir adresten aynı anda en çok bağlantı (varsayılan `MAX_CONNECTIONS_PER_IP`). */
  readonly maxConnectionsPerIp?: number;
  /** Bir adresin açık tutabileceği en çok oda. */
  readonly maxRoomsPerIp?: number;
  readonly timing?: Partial<RoomTiming>;
  /** Ping aralığı; yanıt vermeyen bağlantı bir sonraki pingde kapatılır. */
  readonly heartbeatMs?: number;
  readonly random?: () => number;
  /** Bağlantı başına hız sınırı (varsayılan: 30 mesajlık kova, saniyede 10 dolar). */
  readonly rateLimit?: { readonly burst: number; readonly perSecond: number };
  /** Lobi zamanlaması (testler için). */
  readonly lobby?: { readonly inviteTtlMs?: number; readonly broadcastMs?: number };
  /** Kullanım kayıtları ve rapor (`/api/...`, usage.ts); verilmezse kapalı. İzinli kaynaklar `allowedOrigins`'ten. */
  readonly usage?: Omit<UsageOptions, "allowedOrigins">;
  /** "Dayı'ya söyle" notları ve defter (`/api/not`, `/api/defter`, feedback.ts); verilmezse kapalı. */
  readonly feedback?: Omit<FeedbackOptions, "allowedOrigins">;
  /** Güç puanlarının dosyası (ratings.ts); verilmezse puanlar yalnız bellekte. */
  readonly ratingsFile?: string;
}

export interface KingServer {
  readonly http: Server;
  readonly manager: RoomManager;
  readonly lobby: Lobby;
  readonly port: number;
  readonly usage: Usage | null;
  readonly feedback: Feedback | null;
  close(): Promise<void>;
}

/** Bu kadar mesaj reddedilen bağlantı kapatılır. */
const MAX_REJECTED = 100;
/** Bir bağlantıdan bu kadar yanlış oda kodu / jeton denenirse bağlantı kapatılır (kod tahmini). */
const MAX_MISSES = 20;
/** Bir adresten aynı anda en çok bu kadar bağlantı. */
/** Ortak ağda (aynı Wi‑Fi, kahvehane) birçok oyuncu aynı adresten gelir: 100 kişilik yarış aynı Wi‑Fi'den oynanabilsin
 * (oyuncu başına oyun ve lobi, iki bağlantı). */
export const MAX_CONNECTIONS_PER_IP = 250;

/**
 * İstemcinin adresi. Sunucu Caddy'nin arkasında (127.0.0.1) çalışır: o zaman Caddy'nin eklediği
 * `X-Forwarded-For` başlığının son değeri gerçek istemcidir. Doğrudan bağlantıda soketin adresi.
 */
export function clientIp(remote: string | undefined, forwarded: string | string[] | undefined): string {
  const local = remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
  const header = Array.isArray(forwarded) ? forwarded.join(",") : forwarded;
  if (local && header) {
    const last = header.split(",").map((p) => p.trim()).filter(Boolean).pop();
    if (last) return last;
  }
  return remote ?? "?";
}

/** [0, 1), kriptografik: oda kodları ve dağıtım tohumları tahmin edilemesin. */
const RANDOM_RANGE = 2 ** 48 - 1;
const secureRandom = () => randomInt(0, RANDOM_RANGE) / RANDOM_RANGE;

export async function startServer(options: ServerOptions): Promise<KingServer> {
  const ratings = new Ratings({ file: options.ratingsFile ?? null });
  const manager = new RoomManager({
    ratings,
    decide: options.decide,
    random: options.random ?? secureRandom,
    token: () => randomBytes(16).toString("hex"),
    ...(options.maxRooms !== undefined ? { maxRooms: options.maxRooms } : {}),
    ...(options.maxRoomsPerIp !== undefined ? { maxRoomsPerIp: options.maxRoomsPerIp } : {}),
    ...(options.timing ? { timing: options.timing } : {}),
    onRoomClosedToJoin: (code) => lobby.dropRoom(code),
  });
  const lobby: Lobby = new Lobby({
    id: () => randomBytes(8).toString("hex"),
    ratings,
    acceptsInvite: (room, token) => manager.acceptsInvite(room, token),
    ...options.lobby,
  });
  const isLobbyMessage = (m: { type: string }): m is LobbyClientMessage => (LOBBY_CLIENT_TYPES as readonly string[]).includes(m.type);
  const bucket = options.rateLimit?.burst ?? 30;
  const refillPerMs = (options.rateLimit?.perSecond ?? 10) / 1000;
  const origins = options.allowedOrigins?.filter((o) => o.length > 0) ?? [];

  const usage = options.usage ? createUsage({ ...options.usage, allowedOrigins: origins }) : null;
  const feedback = options.feedback ? createFeedback({ ...options.feedback, allowedOrigins: origins }) : null;

  const http = createServer((req, res) => {
    const ip = clientIp(req.socket.remoteAddress, req.headers["x-forwarded-for"]);
    if (feedback?.handle(req, res, ip) || usage?.handle(req, res, ip)) return;
    if (req.method === "GET" && req.url === "/health") {
      res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" });
      res.end("ok");
      return;
    }
    if (req.method === "GET" && req.url === "/status") {
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify({ rooms: manager.roomCount, playing: manager.playingCount, connections: wss.clients.size }));
      return;
    }
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("not found");
  });

  const wss = new WebSocketServer({
    server: http,
    path: "/ws",
    // Sesli mesaj büyük olabilir; öbür mesajların 8 KB sınırını `parseClientMessage` denetler.
    maxPayload: MAX_VOICE_MESSAGE_BYTES,
    perMessageDeflate: false,
    verifyClient: ({ origin }: { origin: string }) => origins.length === 0 || origins.includes(origin),
  });

  const alive = new WeakMap<WebSocket, boolean>();
  const perIp = new Map<string, number>();

  wss.on("connection", (ws, req) => {
    if (wss.clients.size > (options.maxConnections ?? 2000)) {
      ws.close(1013, "busy");
      return;
    }
    const ip = clientIp(req.socket.remoteAddress, req.headers["x-forwarded-for"]);
    const open = (perIp.get(ip) ?? 0) + 1;
    if (open > (options.maxConnectionsPerIp ?? MAX_CONNECTIONS_PER_IP)) {
      ws.close(1013, "busy");
      return;
    }
    perIp.set(ip, open);
    alive.set(ws, true);
    ws.on("pong", () => alive.set(ws, true));

    const conn: Conn = {
      send(message: ServerMessage) {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
      },
      close() {
        ws.close(1000);
      },
      ip,
    };

    let tokens = bucket;
    let last = Date.now();
    let rejected = 0;
    let misses = 0;
    ws.on("message", (data, isBinary) => {
      const now = Date.now();
      tokens = Math.min(bucket, tokens + (now - last) * refillPerMs);
      last = now;
      if (tokens < 1) {
        if (++rejected > MAX_REJECTED) ws.terminate();
        else conn.send({ type: "error", code: "rateLimited" });
        return;
      }
      tokens -= 1;
      const message = isBinary ? null : parseClientMessage(data.toString());
      if (message === null) {
        if (++rejected > MAX_REJECTED) ws.terminate();
        else conn.send({ type: "error", code: "badMessage" });
        return;
      }
      try {
        if (isLobbyMessage(message)) lobby.message(conn, message);
        else {
          const error = manager.message(conn, message);
          // Oda kodu tahmini: yanlış kod ya da jeton sayılır.
          if ((error === "notFound" || error === "badToken" || error === "kicked") && ++misses > MAX_MISSES) {
            conn.send({ type: "error", code: "tooMany" });
            ws.close(1008, "too many");
          }
        }
      } catch (error) {
        // Beklenmeyen hata odayı ya da sunucuyu düşürmesin.
        console.error("Mesaj işlenemedi", error);
        conn.send({ type: "error", code: "notAllowed" });
      }
    });
    ws.on("close", () => {
      const left = (perIp.get(ip) ?? 1) - 1;
      if (left <= 0) perIp.delete(ip);
      else perIp.set(ip, left);
      lobby.disconnect(conn);
      manager.disconnect(conn);
    });
    ws.on("error", () => ws.terminate());
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (alive.get(ws) === false) {
        ws.terminate();
        continue;
      }
      alive.set(ws, false);
      ws.ping();
    }
  }, options.heartbeatMs ?? 10_000);

  await new Promise<void>((resolve) => http.listen(options.port, options.host ?? "0.0.0.0", resolve));
  const port = (http.address() as AddressInfo).port;

  return {
    http,
    manager,
    lobby,
    port,
    usage,
    feedback,
    async close() {
      clearInterval(heartbeat);
      usage?.close();
      feedback?.close();
      lobby.close();
      manager.closeAll();
      ratings.flush();
      for (const ws of wss.clients) ws.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => http.close(() => resolve()));
    },
  };
}
