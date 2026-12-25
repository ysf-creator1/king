import { suitOf, type CardId } from "@king/engine";
import { useState, type CSSProperties } from "react";
import { PlayingCard } from "../../../components/PlayingCard";
import { useCardScale } from "../../../game/cardScale";
import type { PlayStyle } from "../../../game/settings";
import { cardName, format, strings } from "../../../i18n";
import o from "./OpenHand.module.css";

const t = strings.cards;

/** Karşımdaki eşimin yere açılan eli: kartlarını ben oynarım. Elimdeki gibi dokun-seç, bir daha dokun (ya da tek dokunuş). */
export function OpenStrip({
  seat,
  name,
  cards,
  legal,
  active,
  dimIllegal,
  playStyle,
  onPlay,
  onIllegal,
  onChoose,
}: {
  seat: number;
  name: string;
  /** Gösterim sırasıyla. */
  cards: readonly CardId[];
  legal: readonly CardId[];
  /** Sıra bu elde ve kararı ben veriyorum. */
  active: boolean;
  dimIllegal: boolean;
  playStyle: PlayStyle;
  onPlay(card: CardId): void;
  onIllegal(card: CardId): void;
  onChoose(card: CardId | null): void;
}) {
  const [selected, setSelected] = useState<CardId | null>(null);
  const chosen = active && selected !== null && legal.includes(selected) ? selected : null;
  const choose = (card: CardId | null) => {
    setSelected(card);
    onChoose(card);
  };
  const tap = (card: CardId) => {
    if (!active || !legal.includes(card)) {
      choose(null);
      onIllegal(card);
    } else if (playStyle === "oneTap" || chosen === card) {
      choose(null);
      onPlay(card);
    } else choose(card);
  };
  // Dikeyde 7'den çok kart iki sıra (CSS `data-rows`); ikinci sıra birincinin altını örter, köşeler görünür.
  const back = cards.length > 7 ? Math.ceil(cards.length / 2) : cards.length;
  return (
    <div className={o.strip} role="group" aria-label={format(t.openHand, { name })} data-anchor={`hand-${seat}`} data-active={active || undefined} data-solid style={{ "--gaps": Math.max(1, cards.length - 1) } as CSSProperties}>
      {[cards.slice(0, back), cards.slice(back)].map(
        (row, i) =>
          row.length > 0 && (
            <div key={i} className={o.stripRow}>
              {row.map((card) => {
                const playable = active && legal.includes(card);
                return (
                  <button
                    key={card}
                    type="button"
                    className={o.card}
                    aria-label={[cardName(card), active && !playable ? strings.table.unplayable : null, chosen === card ? strings.table.selectedCard : null].filter(Boolean).join(", ")}
                    aria-disabled={!playable || undefined}
                    data-card={card}
                    data-dim={(active && !playable && dimIllegal) || undefined}
                    data-chosen={chosen === card || undefined}
                    onClick={() => tap(card)}
                  >
                    <PlayingCard card={card} fly={`c:${card}`} />
                  </button>
                );
              })}
            </div>
          ),
      )}
    </div>
  );
}

/** Yandaki oyuncunun yere açılan eli: kutusunun altında renk renk dizili küçük kartlar; yalnız bakılır. */
export function OpenSuits({ seat, name, cards }: { seat: number; name: string; cards: readonly CardId[] }) {
  const small = useCardScale() === 1;
  const suits = [...new Set(cards.map(suitOf))].map((suit) => cards.filter((card) => suitOf(card) === suit));
  return (
    <div className={o.suits} role="img" aria-label={`${format(t.openHand, { name })}: ${cards.map(cardName).join(", ")}`} data-anchor={`hand-${seat}`} data-solid>
      {suits.map((row) => (
        <span key={suitOf(row[0]!)} className={o.suitRow} style={{ "--gaps": Math.max(1, row.length - 1) } as CSSProperties}>
          {row.map((card) => (
            <PlayingCard key={card} card={card} small={small} fly={`c:${card}`} />
          ))}
        </span>
      ))}
    </div>
  );
}
