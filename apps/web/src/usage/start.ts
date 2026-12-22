/**
 * Kullanım kayıtlarını başlatır (main.tsx): açılış olayı, depo izleyicisi, yakalanmamış hatalar ve gönderim anları
 * (açılıştan 3 sn sonra, arka plana geçince, sayfa kapanırken). Kayıt kapalıysa (geliştirme, test) hiçbir şey yapmaz.
 */
import { appStore } from "../game/useGame";
import { appOnlineStore } from "../online/useOnline";
import { appTablesStore } from "../tables/useTables";
import { usage } from "./track";
import { watchUsage } from "./watch";

declare const __BUILD__: string;
/** Derleme damgası (UTC "YYYY-MM-DD HH:MM"), vite.config.ts verir. */
export const BUILD = typeof __BUILD__ === "string" ? __BUILD__ : "dev";

export function startUsage(): void {
  const tracker = usage();
  if (!tracker.enabled) return;
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  const game = appStore();
  tracker.track("acilis", {
    surum: BUILD,
    kaynak: standalone ? "anaekran" : "web",
    ekran: `${screen.width}x${screen.height}`,
    dpr: Math.round(devicePixelRatio * 100) / 100,
    dil: navigator.language.slice(0, 5),
    ilk: tracker.firstVisit,
    gorun: game.getState().settings.showOnline,
  });
  watchUsage({ game, tables: appTablesStore(), online: appOnlineStore(), track: tracker.track, now: () => Date.now() });

  // Telefonda çöken bir şey rapora düşsün: yalnız ileti ve dosya:satır, sayfa başına en çok 5.
  let errors = 0;
  const report = (message: unknown, at: string) => {
    if (++errors > 5) return;
    tracker.track("hata_js", { mesaj: String(message ?? "").slice(0, 40), yer: at.slice(-40), surum: BUILD });
  };
  window.addEventListener("error", (e) => report(e.message, `${String(e.filename || "").split("/").pop() || "?"}:${e.lineno || 0}:${e.colno || 0}`));
  window.addEventListener("unhandledrejection", (e) => {
    const reason = e.reason as { message?: string } | undefined;
    report(reason?.message ?? reason, "promise");
  });
  window.addEventListener("appinstalled", () => tracker.track("kurulum"));

  setTimeout(() => tracker.flush(), 3000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") tracker.flush();
  });
  window.addEventListener("pagehide", () => tracker.flush());
}
