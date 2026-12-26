import type { Ending as EndingInfo } from "@king/games";
import { useEffect } from "react";
import { playSound } from "../../../game/feedback";
import { format, strings } from "../../../i18n";
import { Celebration } from "../Celebration";
import s from "../Tables.module.css";
import e from "./Ending.module.css";

const t = strings.tavla.ending;

/**
 * Sonucu kesinleşen oyun: kaybedene "bitirelim mi" sorusu, kazanana erken zafer. Ekranın ortasında durur;
 * arkadaki çıkış ve menü düğmeleri çalışır (perde dokunmayı tutmaz).
 */
export function Ending({ ending, mine, name, still, sound, onAnswer }: { ending: EndingInfo; mine: boolean; name: string; still: boolean; sound: boolean; onAnswer(type: "concede" | "playOn"): void }) {
  useEffect(() => {
    if (sound && !mine) playSound("big");
  }, [sound, mine]);
  if (mine)
    return (
      <div className={e.veil}>
        <div className={e.card} role="alertdialog" aria-labelledby="ending-title" aria-describedby="ending-text">
          <h2 id="ending-title">{t.ask[ending.kind]}</h2>
          <p id="ending-text">{format(t.askText, { name, n: ending.points })}</p>
          <button type="button" className={[s.main, e.yes].join(" ")} onClick={() => onAnswer("concede")} autoFocus>
            {t.yes}
          </button>
          <button type="button" className={[s.small, e.no].join(" ")} onClick={() => onAnswer("playOn")}>
            {t.no}
          </button>
        </div>
      </div>
    );
  return (
    <div className={e.veil}>
      {!still && <Celebration />}
      <div className={[e.card, e.win].join(" ")} role="status">
        <span className={e.cup} aria-hidden="true">
          🏆
        </span>
        <strong>{t.sure[ending.kind]}</strong>
        <p>{format(t.sureText, { name })}</p>
      </div>
    </div>
  );
}
