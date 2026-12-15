import { defineConfig } from "rolldown";

// Sunucu ve bot iş parçacığı, bağımlılıklarıyla (ws dahil) tek klasöre paketlenir: yayında
// `dist/` klasörünü kopyalamak ve Node ile çalıştırmak yeter, `npm install` gerekmez.
// ws'nin isteğe bağlı yerel hızlandırıcıları paketlenmez (yoksa ws kendi JS koduna düşer).
export default defineConfig({
  input: { main: "src/main.ts", botWorker: "src/botWorker.ts" },
  platform: "node",
  external: ["bufferutil", "utf-8-validate"],
  output: { dir: "dist", format: "esm", entryFileNames: "[name].js", chunkFileNames: "[name]-[hash].js" },
});
