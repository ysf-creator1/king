import { existsSync, readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// GitHub Pages gibi alt yolda yayınlarken BASE_PATH=/repo-adi/ verilir; Oracle'da kök (/) kullanılır.
const base = process.env.BASE_PATH ?? "/";

// Telefonda paylaş menüsünü denemek için HTTPS gerekir (Web Share API yalnız güvenli bağlantıda).
// `npm run dev:https` → apps/web/.cert/ içindeki kendinden imzalı sertifikayı kullanır (scripts/dev-cert.sh üretir).
const certDir = new URL("./.cert/", import.meta.url);
const https =
  process.env.DEV_HTTPS === "1" && existsSync(new URL("key.pem", certDir))
    ? { key: readFileSync(new URL("key.pem", certDir)), cert: readFileSync(new URL("cert.pem", certDir)) }
    : undefined;

export default defineConfig({
  base,
  // Kullanım kayıtlarındaki sürüm (src/usage/start.ts): derleme anı, UTC.
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16).replace("T", " ")) },
  server: { https },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      // Kaydı uygulama yapar (src/pwa/update.ts): yeni sürüm yalnız menüdeyken yüklenir.
      injectRegister: false,
      manifest: {
        // id değişirse kurulu uygulama başka bir uygulama sayılır ve kayıtlar kaybolur: DEĞİŞTİRME.
        id: base,
        name: "Oyunhane",
        short_name: "Oyunhane",
        description: "Kahvehane oyunları tek uygulamada: kart, okey, tavla, satranç, dama, domino ve kelime oyunları. Bilgisayara karşı ya da arkadaşlarınla oyna. İnternetsiz de çalışır.",
        lang: "tr",
        dir: "ltr",
        start_url: base,
        scope: base,
        display: "standalone",
        background_color: "#0E3B2E",
        theme_color: "#0E3B2E",
        categories: ["games"],
        // scripts/make-art.mjs üretir (npm run icons).
        icons: [
          { src: "icons/oyunhane-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/oyunhane-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/oyunhane-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Çevrimdışı: uygulamanın bütün dosyaları ilk açılışta önbelleğe alınır.
        // manifest.webmanifest'i buraya ekleme: eklenti kendisi ekler, iki kez girilirse sw.js çöker.
        globPatterns: ["**/*.{js,css,html,svg,png,webp,woff2}"],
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
