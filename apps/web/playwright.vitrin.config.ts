import { defineConfig, devices } from "@playwright/test";

/**
 * Vitrin (ekran görüntüleri): `npm run vitrin` (kökte) çalıştırır. Sınama değildir, CI'da çalışmaz.
 * e2e'nin önizlemesiyle (4173) çakışmasın diye ayrı bir portta, her seferinde yeni derlemeyle açılır.
 */
const port = 4174;

export default defineConfig({
  testDir: "vitrin",
  timeout: 45_000,
  fullyParallel: true,
  reporter: "line",
  outputDir: "test-results/vitrin",
  use: { baseURL: `http://localhost:${port}` },
  projects: [
    { name: "telefon", use: { ...devices["Pixel 7"] } },
    { name: "yatay", use: { ...devices["Pixel 7 landscape"] } },
    { name: "bilgisayar", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
