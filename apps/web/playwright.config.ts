import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const port = 4173;
/** Çevrimiçi testler için oyun sunucusu (apps/server); geliştirme sunucusuyla (8787) çakışmasın. */
const serverPort = 8788;

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  // CI makinesi yavaş ve değişken: zamanlamaya bağlı tek seferlik takılma bir kez yeniden denenir
  // (raporda "flaky" diye görünür). Hata olursa ayrıntılı rapor CI'da dosya olarak saklanır.
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${port}`, ...devices["Pixel 7"] },
  projects: [{ name: "chromium-mobile" }],
  webServer: [
    {
      // Uygulama, çevrimiçi bölüm bu sunucuya bağlanacak şekilde derlenir. Çevrimdışı bölümler
      // yine hiçbir istek yapmaz (offline.spec.ts denetler); bağlantı yalnız çevrimiçi bölümde açılır.
      command: `npm run build && npx vite preview --port ${port} --strictPort`,
      url: `http://localhost:${port}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { VITE_KING_SERVER: `ws://localhost:${serverPort}/ws` },
    },
    {
      command: "npm run build && node dist/main.js",
      cwd: "../server",
      url: `http://localhost:${serverPort}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        PORT: String(serverPort),
        HOST: "127.0.0.1",
        BOT_THREADS: "1",
        BOT_MIN_MS: "60",
        BOT_MAX_MS: "120",
        TRICK_HOLD_MS: "300",
        GRACE_MS: "3000",
        // Bütün test oyuncuları aynı adresten gelir.
        MAX_ROOMS_PER_IP: "1000",
        MAX_CONNECTIONS_PER_IP: "1000",
        // Dayı'nın defteri (e2e/feedback.spec.ts anahtarı buradan okur).
        USAGE_DIR: join(tmpdir(), "oyunhane-e2e"),
        USAGE_GEO: "0",
      },
    },
  ],
});
