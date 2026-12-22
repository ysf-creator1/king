import { createContext, useContext } from "react";

/**
 * Yeni başlayan için yol gösterme: bir oyunun ilk iki maçında bilgi yazıları açık, oynanamaz kartlar soluk
 * (Ayarlar'daki anahtarlar kapalı olsa da). Sonra Ayarlar ne diyorsa o.
 */
export const GUIDED_GAMES = 2;

/** Masanın tahtalara verdiği bilgi: yol gösterme açık mı, çevrimiçi mi (çevrimiçinde eğitici destekler yok). */
export const GuideContext = createContext<{ readonly guided: boolean; readonly online: boolean }>({ guided: false, online: false });

export const useGuided = (): boolean => useContext(GuideContext).guided;

export const useTableOnline = (): boolean => useContext(GuideContext).online;
