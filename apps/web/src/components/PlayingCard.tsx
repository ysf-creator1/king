import { suitOf, type CardId } from "@king/engine";
import type { CSSProperties } from "react";
import { rankLabel } from "../i18n";
import { RED_SUITS, SuitIcon } from "./SuitIcon";
import s from "./PlayingCard.module.css";

export interface PlayingCardProps {
  readonly card: CardId;
  readonly className?: string;
  readonly style?: CSSProperties;
  /** Küçük boy (özet listeleri için). */
  readonly small?: boolean;
}

/**
 * Kart yüzü. Sayı ve renk iki köşede (alttaki ters çevrilmiş): kart hangi yönden bakılsa ya da
 * yelpazede hangi köşesi görünse okunur. Ortada büyük renk simgesi. Etkileşimi saran bileşen sağlar.
 */
export function PlayingCard({ card, className, style, small }: PlayingCardProps) {
  const suit = suitOf(card);
  const red = RED_SUITS.has(suit);
  const rank = rankLabel(card);
  // Alt köşenin sayısı CSS ile çizilir: metin olarak bir kez geçsin (ekran okuyucu ve
  // erişilebilir ad denetimi kartı "Q" diye okur, "QQ" değil).
  const corner = (extra: string | undefined, drawn: boolean) => (
    <span className={[s.corner, extra].join(" ")}>
      {drawn ? <span className={[s.rank, s.drawnRank].join(" ")} data-rank={rank} /> : <span className={s.rank}>{rank}</span>}
      <SuitIcon suit={suit} size={small ? 12 : 16} className={s.pip} />
    </span>
  );
  return (
    <span
      className={[s.card, red ? s.red : s.black, small ? s.small : "", className ?? ""].join(" ")}
      style={style}
      aria-hidden="true"
    >
      {corner(s.top, false)}
      {!small && <SuitIcon suit={suit} size={30} className={s.big} />}
      {!small && corner(s.bottom, true)}
    </span>
  );
}
