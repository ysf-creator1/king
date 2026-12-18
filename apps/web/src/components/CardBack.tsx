import type { CSSProperties } from "react";
import { DECKS, type DeckId } from "../theme/decks";
import s from "./PlayingCard.module.css";

/** Kart arka yüzü. `deck` verilmezse seçili deste (`--deck-back`) kullanılır. */
export function CardBack({ deck, className, style, fly }: { deck?: DeckId; className?: string; style?: CSSProperties; fly?: string }) {
  const own: CSSProperties | undefined = deck
    ? { background: DECKS[deck].back, boxShadow: `${DECKS[deck].backInset}, 0 4px 10px rgba(0, 0, 0, 0.35)` }
    : undefined;
  return <span className={[s.back, className ?? ""].join(" ")} style={{ ...own, ...style }} aria-hidden="true" data-fly={fly} />;
}
