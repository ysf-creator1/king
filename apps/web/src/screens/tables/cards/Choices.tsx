import { SUITS, suitOf, type CardId, type Suit } from "@king/engine";
import type { ReactNode } from "react";
import { RED_SUITS, SuitIcon } from "../../../components/SuitIcon";
import { format, strings } from "../../../i18n";
import c from "./Cards.module.css";

/** Sayı seçici: − 5 +. Küçük ekranda tek satır yer tutar. */
export function NumberStepper({ label, min, max, value, onChange }: { label: string; min: number; max: number; value: number; onChange(n: number): void }) {
  return (
    <div className={c.stepper} role="group" aria-label={label}>
      <button type="button" className={c.choice} aria-label={strings.cards.less} disabled={value <= min} onClick={() => onChange(value - 1)}>
        −
      </button>
      <output className={c.stepValue} aria-live="polite">
        {value}
      </output>
      <button type="button" className={c.choice} aria-label={strings.cards.more} disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </div>
  );
}

/** Renk seçimi: simge, adı ve elde kaç tane olduğu. */
export function SuitChoices({ label, hand, value, onChange }: { label: string; hand: readonly CardId[]; value: Suit; onChange(suit: Suit): void }) {
  return (
    <div className={c.choices} role="radiogroup" aria-label={label}>
      {SUITS.map((suit) => {
        const n = hand.filter((card) => suitOf(card) === suit).length;
        return (
          <button
            key={suit}
            type="button"
            role="radio"
            aria-checked={suit === value}
            aria-label={`${strings.suits[suit]} ${format(strings.cards.suitCount, { n })}`}
            data-red={RED_SUITS.has(suit) || undefined}
            className={[c.choice, c.suitChoice].join(" ")}
            onClick={() => onChange(suit)}
          >
            <SuitIcon suit={suit} size={22} />
            {format(strings.cards.suitCount, { n })}
          </button>
        );
      })}
    </div>
  );
}

export function ChoiceBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={c.box} aria-label={title}>
      {children}
    </section>
  );
}
