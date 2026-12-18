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

/** Davet bağlantısındaki oyun türü (bilgi için: sayfa "Tavla odasına katılıyorsun" der). */
export const INVITE_GAME_PARAM = "oyun";

/** Odaya davet bağlantısı. */
export function inviteLink(code: string, game?: string): string {
  const base = new URL(import.meta.env.BASE_URL, location.origin);
  base.searchParams.set(INVITE_PARAM, code);
  if (game) base.searchParams.set(INVITE_GAME_PARAM, game);
  return base.toString();
}

/** Adres çubuğundaki davet kodunu (ve oyunu) okur ve adresten siler (yenileyince yeniden açılmasın). */
export function takeInviteCode(): { readonly code: string; readonly game: string | null } | null {
  if (typeof location === "undefined") return null;
  const url = new URL(location.href);
  const code = url.searchParams.get(INVITE_PARAM);
  if (code === null) return null;
  const game = url.searchParams.get(INVITE_GAME_PARAM);
  url.searchParams.delete(INVITE_PARAM);
  url.searchParams.delete(INVITE_GAME_PARAM);
  history.replaceState(history.state, "", url.toString());
  return { code, game };
}
