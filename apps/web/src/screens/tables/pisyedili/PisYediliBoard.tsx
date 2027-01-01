import { SUITS, suitOf, type CardId, type Suit } from "@king/engine";
import { forgotTek, penalty, pisYediliPlayable, type PisYediliMove, type PisYediliView } from "@king/games";
import { useState } from "react";
import { CardBack } from "../../../components/CardBack";
import { PlayingCard } from "../../../components/PlayingCard";
import { DirectionIcon } from "../../../components/icons";
import { cardName, format, strings } from "../../../i18n";
import { CardTable, TrumpBadge } from "../cards/CardTable";
import { ChoiceBox, SuitChoices } from "../cards/Choices";
import c from "../cards/Cards.module.css";
import s from "../Tables.module.css";
import type { FlightHints } from "../../../components/flight/plan";
import type { BoardProps } from "../types";

const t = strings.pisYedili;

/** El sonunda elde kalan kartlar ve cezaları: kahvede olduğu gibi eller açılır. */
export function PisYediliReveal({ view, names }: { view: PisYediliView; names: readonly string[] }) {
  if (view.revealed === null) return null;
  return (
    <ul className={c.revealList}>
      {view.revealed.map((hand, seat) =>
        hand.length === 0 ? null : (
          <li
            key={seat}
            className={c.revealRow}
            aria-label={format(t.leftOf, {
              name: names[seat]!,
              cards: hand.map(cardName).join(", "),
              n: hand.reduce((a, x) => a + penalty(x), 0),
            })}
          >
            <span className={c.revealName} aria-hidden="true">
              {format(t.leftShort, {
                name: names[seat]!,
                n: hand.reduce((a, x) => a + penalty(x), 0),
              })}
            </span>
            {hand.map((card) => (
              <PlayingCard key={card} card={card} small />
            ))}
          </li>
        ),
      )}
    </ul>
  );
}

function SuitPicker({ hand, card, onPick, onCancel }: { hand: readonly CardId[]; card: CardId; onPick(suit: Suit): void; onCancel(): void }) {
  const rest = hand.filter((x) => x !== card);
  const count = (suit: Suit) => rest.filter((x) => suitOf(x) === suit).length;
  const [suit, setSuit] = useState<Suit>(() => SUITS.reduce((a, b) => (count(b) > count(a) ? b : a)));
  return (
    <ChoiceBox title={t.chooseSuit}>
      <SuitChoices label={t.chooseSuit} hand={rest} value={suit} onChange={setSuit} />
      <div className={c.buttons}>
        <button type="button" className={s.small} onClick={onCancel}>
          {t.cancel}
        </button>
        <button type="button" className={s.main} onClick={() => onPick(suit)}>
          {format(t.suitIs, { suit: strings.suits[suit] })}
        </button>
      </div>
    </ChoiceBox>
  );
}

/** Pis Yedili masası: ortada deste ve açık kart, altta el; vale atınca renk seçilir. */
export function PisYediliBoard({ view, seats, canAct, act, settings, say }: BoardProps<PisYediliView, PisYediliMove>) {
  const [jack, setJack] = useState<{ card: CardId; at: number } | null>(null);
  const eventId = view.events.at(-1)?.id ?? 0;
  const picking = jack !== null && jack.at === eventId && canAct ? jack.card : null;
  const legal = canAct ? pisYediliPlayable(view) : [];
  const changed = suitOf(view.top) !== view.suit;

  // Son iki karttan biri atılırken önce "Tek de": demeyen son kartıyla bitiremez.
  const [tekAt, setTekAt] = useState(-1);
  const tekTime = canAct && view.hand.length === 2 && legal.length > 0;
  const tek = tekTime && tekAt === eventId;
  const forgot = canAct && forgotTek(view);
  const saying = tekTime ? { tek } : {};

  const play = (card: CardId) => {
    if (card.endsWith("11") && card.length === 3) setJack({ card, at: eventId });
    else act({ type: "play", card, ...saying });
  };

  // Yerde bir önceki kart altta kalır; yeni kart onun üstüne iner.
  const under = view.discards.at(-1) === view.top ? view.discards.at(-2) : view.discards.at(-1);
  const flights: FlightHints = {
    // Çekilen kartlar desteden çekenin kutusuna uçar; asta atan hariç herkese birer tane.
    extra: view.events
      .filter((e) => e.type === "draw" || e.type === "penaltyDraw" || e.type === "ace")
      .slice(-3)
      .flatMap((e) =>
        (e.type === "ace" ? view.handCounts.flatMap((_, seat) => (seat === e.seat ? [] : [seat])) : [e.seat])
          .filter((seat) => seat !== view.me)
          .map((seat) => ({
            id: `draw-${e.id}-${seat}`,
            from: "deck",
            to: `seat-${seat}`,
            kind: "card" as const,
            count: e.type === "penaltyDraw" ? Number(e.value ?? 1) : 1,
          })),
      ),
  };

  const center = (
    <>
      <button
        type="button"
        data-anchor="deck"
        className={c.deck}
        disabled={!canAct || view.drawn !== null}
        data-active={(canAct && legal.length === 0 && view.drawn === null) || undefined}
        aria-label={format(t.deckLabel, { n: view.deckCount })}
        onClick={() => act({ type: "draw" })}
      >
        <CardBack />
        <span>{format(t.deck, { n: view.deckCount })}</span>
      </button>
      <div className={c.stackCol} data-solid>
        <div className={c.pile} data-zone="pile" role="img" aria-label={format(t.top, { card: cardName(view.top) })}>
          {under !== undefined && under !== view.top && <PlayingCard key={under} card={under} fly={`c:${under}`} />}
          <PlayingCard key={view.top} card={view.top} fly={`c:${view.top}`} />
        </div>
        {view.pending > 0 ? (
          <p className={c.alert}>{format(t.pending, { n: view.pending })}</p>
        ) : forgot ? (
          <p className={c.alert}>{t.forgotShort}</p>
        ) : (
          <span className={c.caption}>{changed ? format(t.suitNow, { suit: strings.suits[view.suit] }) : " "}</span>
        )}
      </div>
      {view.players > 2 && (
        <span className={c.direction} data-solid data-dir={view.dir} role="img" aria-label={view.dir === 1 ? t.dirRight : t.dirLeft}>
          <DirectionIcon size={24} />
        </span>
      )}
    </>
  );

  let status = "";
  if (canAct && picking) status = t.chooseSuit;
  else if (canAct)
    status =
      view.pending > 0
        ? legal.length > 0
          ? t.answerSeven
          : format(t.mustDraw, { n: view.pending })
        : forgot
          ? t.forgotTek
          : tekTime
            ? tek
              ? t.tekReady
              : t.tekHint
            : view.drawn !== null
          ? t.drawnPlayable
          : legal.length > 0
            ? t.yourTurn
            : t.noCard;
  else if (view.turn !== null) status = format(strings.tables.playing, { name: seats.names[view.turn]! });

  // Renk seçilirken "Kart çek" görünmez: önce renk seçilir ya da vazgeçilir.
  const tekButton = tekTime && (
    <button type="button" className={tek ? s.small : s.main} aria-pressed={tek} onClick={() => setTekAt(tek ? -1 : eventId)}>
      {tek ? t.saidTek : t.sayTek}
    </button>
  );
  const drawing = canAct && !picking ? (
    view.drawn !== null ? (
      <button type="button" className={s.main} onClick={() => act({ type: "pass" })}>
        {t.pass}
      </button>
    ) : (
      <button type="button" className={legal.length > 0 ? s.small : s.main} onClick={() => act({ type: "draw" })}>
        {view.pending > 0 ? format(t.drawN, { n: view.pending }) : t.draw}
      </button>
    )
  ) : null;
  const actions = drawing && (
    <>
      {drawing}
      {tekButton}
    </>
  );

  return (
    <CardTable
      view={view}
      seats={seats}
      settings={settings}
      hand={view.hand}
      legal={picking ? [] : legal}
      status={status}
      mine={canAct}
      starter={(view.dealer + 1) % view.players}
      plateLine={(seat) => (view.handCounts[seat] === 1 && view.said[seat] ? t.tek : format(t.cards, { n: view.handCounts[seat]! }))}
      center={center}
      flights={flights}
      handFrom="deck"
      badge={changed ? <TrumpBadge trump={view.suit} label={t.suitLabel} /> : undefined}
      panel={
        picking ? (
          <SuitPicker hand={view.hand} card={picking} onPick={(suit) => act({ type: "play", card: picking, suit, ...saying })} onCancel={() => setJack(null)} />
        ) : undefined
      }
      actions={actions}
      illegal={() => (forgot ? t.forgotTek : view.pending > 0 ? t.onlySeven : view.drawn !== null ? t.onlyDrawn : format(t.mustMatch, { suit: strings.suits[view.suit] }))}
      onPlay={play}
      say={say}
    />
  );
}
