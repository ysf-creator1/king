import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// GitHub Pages gibi alt yolda yayınlarken BASE_PATH=/repo-adi/ verilir; Oracle'da kök (/) kullanılır.
const base = process.env.BASE_PATH ?? "/";

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "auto",
      pwaAssets: { config: true, overrideManifestIcons: true },
      manifest: {
        id: base,
        name: "King · Rıfkı",
        short_name: "King",
        description: "King (Rıfkı) kart oyunu. Bilgisayara karşı oyna, eğitici modla öğren, hesabı tut. İnternetsiz çalışır.",
        lang: "tr",
        dir: "ltr",
        start_url: base,
        scope: base,
        display: "standalone",
        orientation: "portrait",
        background_color: "#0E3B2E",
        theme_color: "#0E3B2E",
        categories: ["games"],
      },
      workbox: {
        // Çevrimdışı: uygulamanın bütün dosyaları ilk açılışta önbelleğe alınır.
        // manifest.webmanifest'i buraya ekleme: eklenti kendisi ekler, iki kez girilirse sw.js çöker.
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
        navigateFallback: "index.html",
        cleanupOutdatedCaches: true,
        // Workbox çalışma zamanı sw.js içine gömülür: tek dosya, ve kurulum hatası sessizce yutulmaz.
        inlineWorkboxRuntime: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  worker: { format: "es" },
  build: { target: "es2022" },
});
