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

/** Kart yüzü (Sade deste). Etkileşimi saran bileşen sağlar. */
export function PlayingCard({ card, className, style, small }: PlayingCardProps) {
  const suit = suitOf(card);
  const red = RED_SUITS.has(suit);
  return (
    <span
      className={[s.card, red ? s.red : s.black, small ? s.small : "", className ?? ""].join(" ")}
      style={style}
      aria-hidden="true"
    >
      <span className={s.rank}>{rankLabel(card)}</span>
      <SuitIcon suit={suit} size={small ? 12 : 20} className={s.pip} />
      {!small && <SuitIcon suit={suit} size={40} className={s.big} />}
    </span>
  );
}
