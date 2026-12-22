import { useState } from "react";
import { useGameStore } from "../../game/useGame";
import { strings } from "../../i18n";
import s from "./Tables.module.css";

const ASKED_KEY = "king.tileShapesAsked";
const t = strings.tiles;

function asked(): boolean {
  try {
    return localStorage.getItem(ASKED_KEY) !== null;
  } catch {
    return true;
  }
}

/**
 * Taş oyununa ilk girişte bir kez (masayı kapatmayan şerit): renkleri ayırt etmekte zorlanan için
 * "Taşlarda şekil göster" ayarını açmayı önerir. Cevap verilince bir daha çıkmaz.
 */
export function TileShapesAsk({ shapes }: { shapes: boolean }) {
  const store = useGameStore();
  const [open, setOpen] = useState(() => !shapes && !asked());
  if (!open) return null;
  const answer = (on: boolean) => {
    try {
      localStorage.setItem(ASKED_KEY, on ? "on" : "off");
    } catch {
      // Depolama kapalıysa yalnız bu açılışta kapanır.
    }
    if (on) store.getState().updateSettings({ tileShapes: true });
    setOpen(false);
  };
  return (
    <div className={s.askBanner} role="region" aria-label={t.shapesAskLabel}>
      <span>{t.shapesAsk}</span>
      <span className={s.askButtons}>
        <button type="button" onClick={() => answer(true)}>
          {t.shapesYes}
        </button>
        <button type="button" onClick={() => answer(false)}>
          {t.shapesNo}
        </button>
      </span>
    </div>
  );
}
