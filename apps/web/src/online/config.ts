/**
 * Çevrimiçi oyun sunucusunun adresi (M7). Derlemede `VITE_KING_SERVER` ile verilir
 * (örn. wss://king.example.com/ws). Geliştirmede verilmemişse aynı makinedeki sunucu
 * (`npm run dev -w @king/server`, port 8787) kullanılır. Yayında verilmemişse çevrimiçi bölüm
 * "sunucu ayarlı değil" der; çevrimdışı bölümler etkilenmez.
 */
export function serverUrl(): string | null {
  const configured = import.meta.env.VITE_KING_SERVER as string | undefined;
  if (configured) return configured;
  if (import.meta.env.DEV && typeof location !== "undefined") {
    return `${location.protocol === "https:" ? "wss" : "ws"}://${location.hostname}:8787/ws`;
  }
  return null;
}

/** Davet bağlantısındaki oda kodu parametresi: https://…/king/?oda=123456 */
export const INVITE_PARAM = "oda";

/** Odaya davet bağlantısı. */
export function inviteLink(code: string): string {
  const base = new URL(import.meta.env.BASE_URL, location.origin);
  base.searchParams.set(INVITE_PARAM, code);
  return base.toString();
}

/** Adres çubuğundaki davet kodunu okur ve adresten siler (yenileyince yeniden açılmasın). */
export function takeInviteCode(): string | null {
  if (typeof location === "undefined") return null;
  const url = new URL(location.href);
  const code = url.searchParams.get(INVITE_PARAM);
  if (code === null) return null;
  url.searchParams.delete(INVITE_PARAM);
  history.replaceState(history.state, "", url.toString());
  return code;
}
