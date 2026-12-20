import { rankOf, suitOf, type CardId } from "@king/engine";
import type { CSSProperties } from "react";
import { rankLabel } from "../i18n";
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
 * Kart yüzü: büyük sayı ve renk iki köşede (alttaki ters çevrilmiş), ortada tek büyük renk simgesi;
 * Vale/Kız/Papaz'da ortada iki başlı figür. Kalabalık simge dizilimi yok: yelpazede üst üste binen
 * kartlarda köşe hep okunur, simgeler birbirine girmez (kullanıcı geri bildirimi, 19.12).
 * Etkileşimi saran bileşen sağlar.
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
      <SuitIcon suit={suit} size={small ? 12 : 16} className={s.pip} />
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
      {!small && !court && <SuitIcon suit={suit} size={30} className={[s.big, value === 14 ? s.ace : ""].join(" ")} />}
      {!small && court && <CourtFigure rank={value as 11 | 12 | 13} suit={suit} red={red} />}
      {!small && corner(s.bottom, true)}
    </span>
  );
}
