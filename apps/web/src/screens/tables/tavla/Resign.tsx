import type { Resign } from "@king/games";
import { useEffect } from "react";
import { Sheet } from "../../../components/Sheet";
import { playSound } from "../../../game/feedback";
import { format, strings } from "../../../i18n";
import { Celebration } from "../Celebration";
import s from "../Tables.module.css";
import e from "./Ending.module.css";
import r from "./Resign.module.css";

const t = strings.tavla.resign;

/** Beyaz bayrak: kumaşı dalgalanır (hareket kapalıyken durur). */
export function Flag({ size, still = true, gold = false }: { size: number; still?: boolean; gold?: boolean }) {
  return (
    <svg className={[r.flag, still ? "" : r.waving, gold ? r.gold : ""].join(" ")} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path className={r.cloth} d="M11 7c6-4 11 3 17 1s8-3 12-1c-2 5-2 10 0 17-5-2-8 0-13 1s-10-4-16-1z" />
      <path className={r.fold} d="M20 7.5c-1 6-1 11 0 16.5M31 7.5c-1.5 5-1.5 11 0 16" />
      <path className={r.pole} d="M10 5v38" />
      <circle className={r.knob} cx="10" cy="4.5" r="2.8" />
    </svg>
  );
}

interface SheetProps {
  readonly name: string;
  /** Ben pes edersem rakibin, o pes ederse benim alacağım sayı. */
  readonly lose: number;
  readonly win: number;
  /** Bu turda reddetti: sonraki turda yine sorulur. */
  readonly refused: boolean;
  onPick(type: "resign" | "askResign"): void;
  onClose(): void;
}

/** "Pes et" paneli: iki seçenek yan yana, ikisinin de sayısı üstünde yazar. */
export function ResignSheet({ name, lose, win, refused, onPick, onClose }: SheetProps) {
  return (
    <Sheet title={t.title} subtitle={t.subtitle} onClose={onClose}>
      <div className={r.choices}>
        <button type="button" className={r.choice} onClick={() => onPick("resign")}>
          <Flag size={54} />
          <strong>{t.mine}</strong>
          <span className={r.points}>{format(t.loses, { n: lose })}</span>
          <small>{format(t.mineText, { name })}</small>
        </button>
        <button type="button" className={[r.choice, r.theirs].join(" ")} disabled={refused} onClick={() => onPick("askResign")}>
          <Flag size={54} gold />
          <strong>{format(t.theirs, { name })}</strong>
          <span className={r.points}>{format(t.wins, { n: win })}</span>
          <small>{refused ? t.refused : t.theirsText}</small>
        </button>
      </div>
    </Sheet>
  );
}

/**
 * Pes teklifinin ortadaki kartı: teklifi alana soru, teklif edene bekleme, rakip pes edince zafer.
 * Arkadaki çıkış ve menü düğmeleri çalışır (perde dokunmayı tutmaz).
 */
export function ResignCard({ resign, me, name, still, sound, onAnswer }: { resign: Resign; me: number; name: string; still: boolean; sound: boolean; onAnswer(type: "resignYes" | "resignNo"): void }) {
  const won = resign.answer === "yes";
  const asked = !won && resign.seat === me;
  useEffect(() => {
    if (sound && won) playSound("big");
  }, [sound, won]);
  if (asked)
    return (
      <div className={e.veil}>
        <div className={[e.card, r.ask].join(" ")} role="alertdialog" aria-labelledby="resign-title" aria-describedby="resign-text">
          <span className={r.top}>
            <Flag size={72} still={still} />
          </span>
          <h2 id="resign-title">{format(t.ask, { name })}</h2>
          <p id="resign-text">{format(t.askText[resign.kind], { name, n: resign.points })}</p>
          <button type="button" className={[s.main, e.yes, r.keep].join(" ")} onClick={() => onAnswer("resignNo")} autoFocus>
            {t.no}
          </button>
          <button type="button" className={[s.small, e.no].join(" ")} onClick={() => onAnswer("resignYes")}>
            {format(t.yes, { n: resign.points })}
          </button>
          <p className={r.free}>{t.free}</p>
        </div>
      </div>
    );
  return (
    <div className={[e.veil, won ? "" : r.light].join(" ")}>
      {won && !still && <Celebration />}
      <div className={[e.card, e.win].join(" ")} role="status">
        <Flag size={won ? 84 : 56} still={still} />
        {won ? <strong>{format(t.won, { name })}</strong> : <b className={r.waitTitle}>{t.sent}</b>}
        <p>{won ? format(t.wonText, { n: resign.points }) : format(t.waiting, { name })}</p>
        {!won && (
          <span className={r.dots} aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        )}
      </div>
    </div>
  );
}
