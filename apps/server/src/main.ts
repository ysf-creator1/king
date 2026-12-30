/**
 * Sunucuyu başlatır. Ayarlar ortam değişkenlerinden:
 * - PORT (8787), HOST (0.0.0.0; Caddy arkasında 127.0.0.1)
 * - ALLOWED_ORIGINS: virgülle ayrılmış izinli kaynaklar (boşsa hepsi; yayında mutlaka ver)
 * - BOT_THREADS: bot iş parçacığı sayısı (varsayılan: çekirdek sayısı − 1, en az 1)
 * - MAX_ROOMS (500), MAX_ROOMS_PER_IP (16), MAX_CONNECTIONS_PER_IP (250)
 * - Zamanlama (ms; testler için): BOT_MIN_MS, BOT_MAX_MS, TRICK_HOLD_MS, GRACE_MS
 * - USAGE_DIR: kullanım kayıtlarının, Dayı'nın defterinin ve güç puanlarının (puanlar.json) klasörü (yayında /var/lib/oyunhane); verilmezse ilk ikisi kapalı, puanlar yalnız bellekte
 * - USAGE_GEO=0: konum veritabanını indirme (testler)
 */
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { createWorkerPool } from "./botPool.js";
import type { RoomTiming } from "./room.js";
import { startServer } from "./server.js";

// Beklenmeyen bir hata bütün masaları kapatmasın: günlüğe yazılır, süreç sürer.
process.on("uncaughtException", (error) => console.error("Yakalanmamış hata", error));
process.on("unhandledRejection", (reason) => console.error("Yakalanmamış söz reddi", reason));

const env = process.env;
const threads = Number(env.BOT_THREADS) || Math.max(1, availableParallelism() - 1);
const timing: Partial<Record<keyof RoomTiming, number>> = {};
for (const [key, name] of [
  ["botMinMs", "BOT_MIN_MS"],
  ["botMaxMs", "BOT_MAX_MS"],
  ["trickHoldMs", "TRICK_HOLD_MS"],
  ["graceMs", "GRACE_MS"],
] as const) {
  const value = Number(env[name]);
  if (env[name] !== undefined && Number.isFinite(value) && value >= 0) timing[key] = value;
}
const pool = createWorkerPool(new URL("./botWorker.js", import.meta.url), threads);

const server = await startServer({
  port: Number(env.PORT) || 8787,
  host: env.HOST || "0.0.0.0",
  decide: pool.decide,
  allowedOrigins: (env.ALLOWED_ORIGINS ?? "").split(",").map((o) => o.trim()),
  maxRooms: Number(env.MAX_ROOMS) || 500,
  ...(Number(env.MAX_ROOMS_PER_IP) > 0 ? { maxRoomsPerIp: Number(env.MAX_ROOMS_PER_IP) } : {}),
  ...(Number(env.MAX_CONNECTIONS_PER_IP) > 0 ? { maxConnectionsPerIp: Number(env.MAX_CONNECTIONS_PER_IP) } : {}),
  timing,
  ...(env.USAGE_DIR ? { usage: { dir: env.USAGE_DIR, page: new URL("./rapor.html", import.meta.url), geo: env.USAGE_GEO !== "0" }, ratingsFile: join(env.USAGE_DIR, "puanlar.json"), feedback: { dir: env.USAGE_DIR, page: new URL("./defter.html", import.meta.url) } } : {}),
});
console.log(`King sunucusu hazır: port ${server.port}, ${threads} bot iş parçacığı`);

const shutdown = async () => {
  await server.close();
  await pool.close();
  process.exit(0);
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
