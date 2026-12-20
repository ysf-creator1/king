import type { CardId } from "@king/engine";
import type { PistiMove, PistiView } from "@king/games";
import { useEffect, useState } from "react";
import { CardBack } from "../../../components/CardBack";
import { PlayingCard } from "../../../components/PlayingCard";
import { motionScale } from "../../../game/motion";
import { timingFor } from "../../../game/settings";
import { cardName, format, strings } from "../../../i18n";
import { CardTable } from "../cards/CardTable";
import c from "../cards/Cards.module.css";
import type { FlightHints } from "../../../components/flight/plan";
import type { BoardProps } from "../types";

const t = strings.pisti;

/** Yığındaki kartın hafif eğikliği (derece): karttan türetilir, kart üste çıkınca da kıpırdamaz. */
function tilt(card: string, i: number): number {
  let h = i * 7;
  for (const ch of card) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return (h % 9) - 4;
}

/** Alınan yığın kısa süre görünür: hangi kartla neyin alındığı. Oyunu bekletmez: sıradaki kart atılınca kalkar. */
function useCapture(view: PistiView, hold: number) {
  const id = view.events.at(-1)?.id ?? 0;
  const capture = view.lastPlay?.captured && view.pile.length === 0 ? view.lastPlay : null;
  const [gone, setGone] = useState(id);
  useEffect(() => {
    const timer = setTimeout(() => setGone(id), hold);
    return () => clearTimeout(timer);
  }, [id, hold]);
  return capture !== null && gone !== id ? capture : null;
}

/** Pişti masası: ortada deste ve yığın, altta el. */
export function PistiBoard({ view, seats, canAct, act, settings, say }: BoardProps<PistiView, PistiMove>) {
  // Alınan kartlar önce yere iner (uçuş en çok 420 ms × hız), sonra bir süre görünür.
  const capture = useCapture(view, Math.round(420 * motionScale(settings) + timingFor(settings).trickHold * 0.5));
  const top = view.pile.at(-1) ?? null;
  const plateLine = (seat: number) => {
    // Piştiler el sonunu beklemeden görünsün: puan tablosu el bitince yazılır.
    const pistiPoints = view.pistis[seat]!.reduce((a, b) => a + b, 0);
    return pistiPoints > 0 ? format(t.takenPisti, { n: view.takenCounts[seat]!, pts: pistiPoints }) : format(t.taken, { n: view.takenCounts[seat]! });
  };
  const shown: (CardId | null)[] = capture ? [capture.on, capture.card] : view.pile.slice(-3);
  // Alınan kartlar alanın kutusuna kapanarak gider; dağıtımda yerdekiler ve eller desteden gelir.
  const lastEvent = view.events.at(-1);
  const others = Array.from({ length: view.players }, (_, seat) => seat).filter((seat) => seat !== view.me);
  const redeal = lastEvent?.type !== "deal" && view.handCounts.slice(0, view.players).every((n) => n === 4);
  const flights: FlightHints = {
    origin: (key) => (lastEvent?.type === "deal" && view.pile.includes(key.slice(2) as CardId) ? { anchor: "deck", faceDown: true } : null),
    // Alış: alttaki kartlar alınan iki kartın altında kalır (ayrıca uçmaz); gösterim bitince hepsi birlikte alana gider.
    dest: () => (view.lastPlay?.captured && capture === null ? { anchor: `seat-${view.lastPlay.seat}`, faceDown: true } : null),
    extra: redeal
      ? others.map((seat) => ({
          id: `redeal-${view.round}-${view.deckCount}-${seat}`,
          from: "deck",
          to: `seat-${seat}`,
          kind: "card" as const,
          count: 2,
        }))
      : [],
  };
  const center = (
    <>
      <div className={c.stackCol} data-anchor="deck">
        <CardBack />
        <span className={c.caption}>{format(t.deck, { n: view.deckCount })}</span>
      </div>
      <div className={c.stackCol}>
        <div
          className={[c.pile, capture ? c.pileWide : ""].join(" ")}
          data-zone="pile"
          role="img"
          aria-label={
            capture
              ? format(t.captured, {
                  name: seats.names[capture.seat]!,
                  card: cardName(capture.card),
                })
              : top
                ? format(t.pileTop, {
                    card: cardName(top),
                    n: view.pile.length,
                  })
                : t.pileEmpty
          }
        >
          {shown.map((card, i) => {
            // Yığın üst üste, aynı yerde ve hafif eğik: üstteki kart alttakinin yazılarını tümüyle örter.
            // Alışta alınan kart, altındaki kartın köşesi açıkta kalacak kadar kayık durur.
            const last = i === shown.length - 1;
            const style = capture
              ? { left: last ? "calc(var(--card-w) * 0.5)" : 0 }
              : { left: 6, top: 4, transform: `rotate(${tilt(card ?? "back", i)}deg)` };
            return card === null ? (
              <CardBack key={`b${i}`} style={style} />
            ) : (
              <PlayingCard key={card} card={card} fly={`c:${card}`} style={style} />
            );
          })}
        </div>
        <span className={c.caption}>
          {capture?.pisti ? format(t.pistiShout, { n: capture.pisti }) : capture ? format(t.takes, { name: seats.names[capture.seat]! }) : view.pile.length > 0 ? format(t.pileCount, { n: view.pile.length }) : t.pileEmpty}
        </span>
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
      legal={canAct ? view.hand : []}
      status={status}
      mine={canAct}
      plateLine={plateLine}
      center={center}
      flights={flights}
      handFrom="deck"
      illegal={() => strings.okey.notYourTurn}
      onPlay={(card) => act({ type: "play", card })}
      say={say}
    />
  );
}
