import type { CardId } from "@king/engine";
import type { PistiMove, PistiView } from "@king/games";
import { useEffect, useState } from "react";
import { CardBack } from "../../../components/CardBack";
import { PlayingCard } from "../../../components/PlayingCard";
import { timingFor } from "../../../game/settings";
import { cardName, format, strings } from "../../../i18n";
import { CardTable } from "../cards/CardTable";
import c from "../cards/Cards.module.css";
import type { BoardProps } from "../types";

const t = strings.pisti;

/** Alınan yığın kısa süre görünür: hangi kartla neyin alındığı. */
function useCapture(view: PistiView, hold: number) {
  const id = view.events.at(-1)?.id ?? 0;
  const capture = view.lastPlay?.captured && view.pile.length === 0 ? view.lastPlay : null;
  const [gone, setGone] = useState(id);
  useEffect(() => {
    const timer = setTimeout(() => setGone(id), hold + 400);
    return () => clearTimeout(timer);
  }, [id, hold]);
  return capture !== null && gone !== id ? capture : null;
}

/** Pişti masası: ortada deste ve yığın, altta el. */
export function PistiBoard({ view, seats, canAct, act, settings, say }: BoardProps<PistiView, PistiMove>) {
  const capture = useCapture(view, timingFor(settings.speed).trickHold);
  const top = view.pile.at(-1) ?? null;
  const plateLine = (seat: number) => {
    // Piştiler el sonunu beklemeden görünsün: puan tablosu el bitince yazılır.
    const pistiPoints = view.pistis[seat]!.reduce((a, b) => a + b, 0);
    return pistiPoints > 0 ? format(t.takenPisti, { n: view.takenCounts[seat]!, pts: pistiPoints }) : format(t.taken, { n: view.takenCounts[seat]! });
  };
  const shown: (CardId | null)[] = capture ? [capture.on, capture.card] : view.pile.slice(-3);
  const center = (
    <>
      <div className={c.stackCol}>
        <CardBack />
        <span className={c.caption}>{format(t.deck, { n: view.deckCount })}</span>
      </div>
      <div className={c.stackCol}>
        <div className={c.pile} role="img" aria-label={capture ? format(t.captured, { name: seats.names[capture.seat]!, card: cardName(capture.card) }) : top ? format(t.pileTop, { card: cardName(top), n: view.pile.length }) : t.pileEmpty}>
          {shown.map((card, i) => (card === null ? <CardBack key={`b${i}`} style={{ left: i * 6 }} /> : <PlayingCard key={card} card={card} style={{ left: i * 6 }} />))}
        </div>
        <span className={c.caption}>{capture?.pisti ? format(t.pistiShout, { n: capture.pisti }) : view.pile.length > 0 ? format(t.pileCount, { n: view.pile.length }) : t.pileEmpty}</span>
      </div>
    </>
  );
  let status = "";
  if (canAct) status = top === null ? t.yourTurnEmpty : t.yourTurn;
  else if (view.turn !== null) status = format(strings.tables.playing, { name: seats.names[view.turn]! });
  return (
    <CardTable
      view={view}
      seats={seats}
      settings={settings}
      hand={view.hand}
      legal={canAct && !capture ? view.hand : []}
      status={status}
      mine={canAct}
      plateLine={plateLine}
      center={center}
      illegal={() => strings.okey.notYourTurn}
      onPlay={(card) => act({ type: "play", card })}
      say={say}
    />
  );
}
