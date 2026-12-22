import { Component, type ErrorInfo, type ReactNode } from "react";
import { strings } from "../i18n";
import s from "./ErrorBoundary.module.css";

/** Yeni sürüm yüklenirken eski dosya bulunamazsa sayfa bir kez kendiliğinden yenilenir. */
const RELOADED_KEY = "king.preloadReloaded";

/** Vite'ın parça yükleme hatası: güncelleme sırasında eski dosya silinmiş olabilir. Bir kez yenile. */
export function watchPreloadErrors(win: Window = window): void {
  win.addEventListener("vite:preloadError", (event) => {
    try {
      if (win.sessionStorage.getItem(RELOADED_KEY) === "1") return;
      win.sessionStorage.setItem(RELOADED_KEY, "1");
    } catch {
      return;
    }
    event.preventDefault();
    win.location.reload();
  });
  // Sayfa sorunsuz açıldıysa sonraki güncellemede yeniden denenebilsin.
  win.setTimeout(() => {
    try {
      win.sessionStorage.removeItem(RELOADED_KEY);
    } catch {
      // yok say
    }
  }, 30_000);
}

/** Beklenmeyen hata beyaz ekran bırakmasın: kısa açıklama ve "Yeniden aç" düğmesi. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error("Uygulama hatası", error, info.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const t = strings.errorBoundary;
    return (
      <main className={s.screen} role="alert">
        <h1 className={s.title}>{t.title}</h1>
        <p className={s.body}>{t.body}</p>
        <button type="button" className={s.button} onClick={() => window.location.reload()}>
          {t.reload}
        </button>
      </main>
    );
  }
}
