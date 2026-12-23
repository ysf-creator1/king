import { createContext, useContext } from "react";

/** Yeni oyuncuya ilk maçlarında yavaşlık lafı atılmaz (yol gösterme yok: bilgi yazıları ve soluk kartlar yalnız ayarlardan). */
export const NEWCOMER_GAMES = 2;

/** Masanın tahtalara verdiği bilgi: çevrimiçi mi (çevrimiçinde eğitici destekler yok). */
export const GuideContext = createContext<{ readonly online: boolean }>({ online: false });

export const useTableOnline = (): boolean => useContext(GuideContext).online;
