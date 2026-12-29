import { SUITS, suitOf, type Suit } from "@king/engine";
import { MAX_BID, PASS, lowestBid, playableCards, sideTricks, type BatakMove, type BatakView } from "@king/games";
import { useState } from "react";
import { format, strings } from "../../../i18n";
import { CardTable, TrumpBadge } from "../cards/CardTable";
import { ChoiceBox, NumberStepper, SuitChoices } from "../cards/Choices";
import c from "../cards/Cards.module.css";
import s from "../Tables.module.css";
import type { BoardProps } from "../types";

const t = strings.batak;

function Auction({ view, act }: { view: BatakView; act(move: BatakMove): void }) {
  const spades = view.rules.mode === "spades";
  const lowest = lowestBid(view);
  const [chosen, setChosen] = useState<number | null>(null);
  if (lowest === null) return null;
  const value = Math.max(lowest, chosen ?? lowest);
  return (
    <ChoiceBox title={spades ? t.promise : t.auction}>
      <NumberStepper label={spades ? t.promise : t.auction} min={lowest} max={MAX_BID} value={value} onChange={setChosen} />
      <div className={c.buttons}>
        {!spades && (
          <button type="button" className={s.small} onClick={() => act({ type: "bid", bid: PASS })}>
            {t.pass}
          </button>
        )}
        <button type="button" className={s.main} onClick={() => act({ type: "bid", bid: value })}>
          {format(t.say, { n: value })}
        </button>
      </div>
    </ChoiceBox>
  );
}

function TrumpChoice({ view, act }: { view: BatakView; act(move: BatakMove): void }) {
  const count = (suit: Suit) => view.hand.filter((card) => suitOf(card) === suit).length;
  const [suit, setSuit] = useState<Suit>(() => SUITS.reduce((a, b) => (count(b) > count(a) ? b : a)));
  return (
    <ChoiceBox title={t.chooseTrump}>
      <SuitChoices label={t.chooseTrump} hand={view.hand} value={suit} onChange={setSuit} />
      <div className={c.buttons}>
        <button type="button" className={s.main} onClick={() => act({ type: "trump", suit })}>
          {format(t.trumpIs, { suit: strings.suits[suit] })}
        </button>
      </div>
    </ChoiceBox>
  );
}

/** Batak masası: önce ihale, sonra koz, sonra 13 el. */
export function BatakBoard({ view, seats, canAct, act, settings, say }: BoardProps<BatakView, BatakMove>) {
  const spades = view.rules.mode === "spades";
  const declaring = (seat: number) => view.declarer !== null && (seat === view.declarer || (view.rules.mode === "partners" && seat % 2 === view.declarer % 2));
  const plateLine = (seat: number): string | null => {
    const bid = view.bids[seat]!;
    if (view.step === "bid") return bid === null ? null : bid === PASS ? t.passed : format(t.said, { n: bid });
    const target = spades ? bid : declaring(seat) ? view.contract : null;
    return target === null ? format(t.tricks, { n: sideTricks(view, seat) }) : format(t.tricksOf, { n: sideTricks(view, seat), of: target });
  };

  const name = view.turn === null ? "" : seats.names[view.turn]!;
  let status = "";
  const { openSeat } = view;
  const openTurn = openSeat !== null && view.turn === openSeat;
  const boss = view.declarer === null ? "" : seats.names[view.declarer]!;
  if (openTurn) status = canAct ? t.playOpen : format(openSeat === view.me ? t.playsYours : t.playsOpen, { name: boss });
  else if (canAct) status = view.step === "bid" ? (spades ? t.yourPromise : t.yourBid) : view.step === "trump" ? t.yourTrump : view.trick.length === 0 ? t.lead : strings.table.yourTurn;
  else if (view.phase === "play" && view.turn !== null) status = format(view.step === "bid" ? (spades ? t.promising : t.bidding) : view.step === "trump" ? t.choosing : strings.tables.playing, { name });

  // Koz maçada ilk sözler söylenirken herkes ortada görür: 3 fazla alan da batar.
  const warning = spades && view.step === "bid" && view.round === 0 ? <p className={c.warning}>{t.overWarning}</p> : undefined;
  const panel = !canAct ? undefined : view.step === "bid" ? (
    <>
      {warning}
      <Auction key={view.round} view={view} act={act} />
    </>
  ) : view.step === "trump" ? <TrumpChoice view={view} act={act} /> : undefined;
  return (
    <CardTable
      view={view}
      seats={seats}
      settings={settings}
      hand={view.hand}
      trick={view.trick}
      history={view.history}
      trump={view.trump}
      legal={canAct ? playableCards(view) : []}
      {...(openSeat === null ? {} : { open: { seat: openSeat, cards: view.openHand, turn: canAct && openTurn } })}
      // Açık el varken yanlış ele dokunana neden söylenir; kart kuralı uyarıları ortak masadan.
      {...(openSeat === view.me ? { illegal: () => format(t.partnerPlays, { name: boss }) } : openSeat !== null && !canAct ? { illegal: () => strings.okey.notYourTurn } : {})}
      status={status}
      mine={canAct}
      starter={view.declarer ?? (view.dealer + 1) % view.players}
      plateLine={plateLine}
      panel={panel}
      center={warning}
      badge={<TrumpBadge trump={view.trump} />}
      onPlay={(card) => act({ type: "play", card })}
      say={say}
    />
  );
}
