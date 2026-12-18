import { rankOf, suitOf, type CardId } from "@king/engine";
import type { CSSProperties } from "react";
import { rankLabel } from "../i18n";
import { PIP_LAYOUT } from "./cardFace";
import { CourtFigure } from "./CourtFigure";
import { RED_SUITS, SuitIcon } from "./SuitIcon";
import s from "./PlayingCard.module.css";

export interface PlayingCardProps {
  readonly card: CardId;
  readonly className?: string;
  readonly style?: CSSProperties;
  /** Küçük boy (özet listeleri için). */
  readonly small?: boolean;
  /** Uçuş anahtarı (components/flight): masada yer değiştirince oradan buraya uçar. */
  readonly fly?: string;
}

/**
 * Kart yüzü (klasik): sayı ve renk iki köşede (alttaki ters çevrilmiş), ortada gerçek kâğıttaki gibi
 * simge dizilimi; As'ta tek büyük simge, Vale/Kız/Papaz'da iki başlı figür. Etkileşimi saran bileşen sağlar.
 */
export function PlayingCard({ card, className, style, small, fly }: PlayingCardProps) {
  const suit = suitOf(card);
  const red = RED_SUITS.has(suit);
  const rank = rankLabel(card);
  const value = rankOf(card);
  const court = value >= 11 && value <= 13;
  const under = value === 6 || value === 9 ? s.underlined : "";
  // Alt köşenin sayısı CSS ile çizilir: metin olarak bir kez geçsin (ekran okuyucu ve
  // erişilebilir ad denetimi kartı "Q" diye okur, "QQ" değil).
  const corner = (extra: string | undefined, drawn: boolean) => (
    <span className={[s.corner, extra].join(" ")}>
      {drawn ? <span className={[s.rank, s.drawnRank, under].join(" ")} data-rank={rank} /> : <span className={[s.rank, under].join(" ")}>{rank}</span>}
      <SuitIcon suit={suit} size={small ? 12 : 13} className={s.pip} />
    </span>
  );
  return (
    <span
      className={[s.card, red ? s.red : s.black, small ? s.small : "", court ? s.isCourt : "", className ?? ""].join(" ")}
      style={style}
      aria-hidden="true"
      data-fly={fly}
    >
      {corner(s.top, false)}
      {!small && value === 14 && <SuitIcon suit={suit} size={30} className={s.big} />}
      {!small && court && <CourtFigure rank={value as 11 | 12 | 13} suit={suit} red={red} />}
      {!small &&
        PIP_LAYOUT[value]?.map((p, i) => (
          <span key={i} className={s.centerPip} style={{ left: `${p.x}%`, top: `${p.y}%`, transform: `translate(-50%, -50%)${p.flip ? " rotate(180deg)" : ""}` }}>
            <SuitIcon suit={suit} size={14} />
          </span>
        ))}
      {!small && corner(s.bottom, true)}
    </span>
  );
}
