import { suitOf, type CardId, type Suit } from "@king/engine";
import { cardName, rankLabel, strings } from "../i18n";
import type { Segment } from "../coach/reasonText";
import { RED_SUITS, SuitIcon } from "./SuitIcon";
import s from "./RichText.module.css";

/** Metin içinde kart: renk simgesi + değer ("♠10"); ekran okuyucu "Maça 10" okur. */
export function InlineCard({ card }: { card: CardId }) {
  const suit = suitOf(card);
  return (
    <span className={[s.card, RED_SUITS.has(suit) ? s.red : ""].join(" ")} role="img" aria-label={cardName(card)}>
      <SuitIcon suit={suit} size={13} className={s.icon} />
      {rankLabel(card)}
    </span>
  );
}

export function InlineSuit({ suit }: { suit: Suit }) {
  return (
    <span className={[s.card, RED_SUITS.has(suit) ? s.red : ""].join(" ")} role="img" aria-label={strings.suits[suit]}>
      <SuitIcon suit={suit} size={13} className={s.icon} />
    </span>
  );
}

/** Koç metni: düz yazı + satır içi kart ve renk simgeleri. */
export function RichText({ segments }: { segments: readonly Segment[] }) {
  return (
    <>
      {segments.map((p, i) =>
        typeof p === "string" ? <span key={i}>{p}</span> : "card" in p ? <InlineCard key={i} card={p.card} /> : <InlineSuit key={i} suit={p.suit} />,
      )}
    </>
  );
}
