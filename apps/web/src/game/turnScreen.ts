import { useSyncExternalStore } from "react";
import { track } from "../usage/track";

/**
 * Ekranı düğmeyle yan çevirme (Android). Uygulama yön istemezse Chrome telefonun "Otomatik döndür" ayarına uyar; ayar
 * kapalıysa (Xiaomi'de sık) masa hiç yan dönmez. Yatay kilidi bu ayara bakmaz, ama Chrome onu yalnız tam ekranda verir.
 * iPhone'da kilit yoktur: orada düğme çıkmaz, telefon yan çevrilir.
 */
type Lockable = ScreenOrientation & { lock?(orientation: "landscape"): Promise<void> };
/** Telefon "oldu" deyip dönmeyebilir: bu kadar beklenir. */
const TURN_MS = 1500;

let held = false;
const listeners = new Set<() => void>();
function setHeld(on: boolean): void {
  if (held === on) return;
  held = on;
  listeners.forEach((f) => f());
}

const orientation = (): Lockable | undefined => (typeof screen === "undefined" ? undefined : (screen.orientation as Lockable | undefined));
const isLandscape = () => window.innerWidth > window.innerHeight;

/** Yalnız telefon: bilgisayarda `lock` vardır ama hep reddeder, tablette yatay düzen zaten sığar. */
export function canTurn(): boolean {
  return typeof orientation()?.lock === "function" && typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 600;
}

function turned(): Promise<boolean> {
  return new Promise((resolve) => {
    const started = Date.now();
    const look = () => {
      if (isLandscape()) resolve(true);
      else if (Date.now() - started >= TURN_MS) resolve(false);
      else setTimeout(look, 100);
    };
    look();
  });
}

/** Dokunuşun içinde çağrılır (tam ekran bunu ister). Ekran yan döndüyse true. */
export async function turnToLandscape(): Promise<boolean> {
  let ok = false;
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    await orientation()!.lock!("landscape");
    ok = await turned();
  } catch {
    // Tarayıcı izin vermedi: aşağıda geri alınır, oyuncuya telefonun ayarı anlatılır.
  }
  // Beklerken tam ekrandan çıkıldıysa kilit de gitmiştir.
  if (ok && document.fullscreenElement) setHeld(true);
  else release();
  track("ayar", { ayar: "yanCevir", deger: ok ? "oldu" : "olmadi" });
  return ok;
}

function release(): void {
  setHeld(false);
  try {
    orientation()?.unlock?.();
  } catch {
    // Kilit yoksa bazı tarayıcılar hata verir.
  }
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
}

/** Yönü telefona geri bırakır (yalnız düğmeyle çevrildiyse). */
export function turnBack(): void {
  if (held) release();
}

function subscribe(change: () => void): () => void {
  listeners.add(change);
  return () => listeners.delete(change);
}

/** Ekran düğmeyle mi yan duruyor? */
export function useTurned(): boolean {
  return useSyncExternalStore(subscribe, () => held, () => false);
}

/** Telefonun geri tuşu tam ekrandan çıkarır; tarayıcı kilidi de bırakır. */
export function watchFullscreen(): () => void {
  const onChange = () => {
    if (!document.fullscreenElement) setHeld(false);
  };
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}
