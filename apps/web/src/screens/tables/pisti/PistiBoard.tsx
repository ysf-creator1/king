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

/** Elin son kartından sonra yeni dört kart hemen değil, bu süre sonra dağıtılır: son kart yere insin, görülsün. */
function useDealHold(view: PistiView, hold: number): boolean {
  const lastEvent = view.events.at(-1);
  const id = lastEvent?.id ?? 0;
  const redealt = lastEvent?.type !== "deal" && view.phase === "play" && view.handCounts.slice(0, view.players).every((n) => n === 4);
  const [done, setDone] = useState(id);
  useEffect(() => {
    const timer = setTimeout(() => setDone(id), hold);
    return () => clearTimeout(timer);
  }, [id, hold]);
  return redealt && hold > 0 && done !== id;
}

/** Yerdeki son yığın (alışta alınan kartlar yerinde kalıp sonra birlikte gitsin diye). */
function usePrevPile(pile: readonly (CardId | null)[]): readonly (CardId | null)[] {
  const [kept, setKept] = useState(pile);
  // İçerikle karşılaştırılır: görüş her çizimde yeni dizi verse de döngüye girmez.
  if (pile.length > 0 && pile.map(String).join() !== kept.map(String).join()) setKept(pile);
  return pile.length > 0 ? pile : kept;
}

/** Pişti masası: ortada deste ve yığın, altta el. */
export function PistiBoard({ view: live, seats, canAct: liveCanAct, act, settings, say }: BoardProps<PistiView, PistiMove>) {
  // Alınan kartlar önce yere iner (uçuş en çok 420 ms × hız), sonra bir süre görünür.
  const land = 420 * motionScale(settings);
  const trickHold = timingFor(settings).trickHold;
  const captureHold = Math.round(land + trickHold * 0.5);
  const capture = useCapture(live, captureHold);
  // Yeni el: son kart iner ve biraz durur; alışla bittiyse alınanlar alana gidince dağıtılır.
  const dealing = useDealHold(live, Math.round(live.lastPlay?.captured ? captureHold + land + trickHold * 0.25 : land + trickHold * 0.4));
  // Dağıtım beklerken eller boş, yeni kartlar destede görünür.
  const view: PistiView = dealing
    ? { ...live, hand: [], handCounts: live.handCounts.map(() => 0), deckCount: live.deckCount + live.players * 4 }
    : live;
  const canAct = liveCanAct && !dealing;
  const prevPile = usePrevPile(view.pile);
  const top = view.pile.at(-1) ?? null;
  const plateLine = (seat: number) => {
    // Piştiler el sonunu beklemeden görünsün: puan tablosu el bitince yazılır.
    const pistiPoints = view.pistis[seat]!.reduce((a, b) => a + b, 0);
    return pistiPoints > 0 ? format(t.takenPisti, { n: view.takenCounts[seat]!, pts: pistiPoints }) : format(t.taken, { n: view.takenCounts[seat]! });
  };
  // Yığının bütün kartları üst üste çizilir (eğik kenarları görünür, hiçbiri birden kaybolmaz).
  // Alışta alınan yığın yerinde kalır, alan kart yanına kayık iner; sonra hepsi alanın kutusuna gider.
  const under = capture ? (prevPile.at(-1) === capture.on ? prevPile : [capture.on]) : view.pile;
  // Alınan kartlar alanın kutusuna kapanarak gider; dağıtımda yerdekiler ve eller desteden gelir.
  const lastEvent = view.events.at(-1);
  const others = Array.from({ length: view.players }, (_, seat) => seat).filter((seat) => seat !== view.me);
  const redeal = lastEvent?.type !== "deal" && view.handCounts.slice(0, view.players).every((n) => n === 4);
  const flights: FlightHints = {
    origin: (key) =>
      lastEvent?.type === "deal" && (key.startsWith("b:") || view.pile.includes(key.slice(2) as CardId)) ? { anchor: "deck", faceDown: true } : null,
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
      <div className={c.stackCol} data-anchor="deck" data-solid>
        <CardBack />
        <span className={c.caption}>{format(t.deck, { n: view.deckCount })}</span>
      </div>
      <div className={c.stackCol} data-solid>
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
          {under.map((card, i) => {
            // Yığın üst üste, aynı yerde ve hafif eğik: üstteki kart alttakinin yazılarını tümüyle örter.
            // Eğiklik kartın yığındaki yerinden: yeni kart gelince alttakiler kıpırdamaz.
            const style = { left: 6, top: 4, transform: `rotate(${tilt(card ?? `back${i}`, i)}deg)` };
            return card === null ? (
              <CardBack key={`b${i}`} fly={`b:${view.round}:${i}`} style={style} />
            ) : (
              <PlayingCard key={card} card={card} fly={`c:${card}`} style={style} />
            );
          })}
          {capture && (
            // Alan kart, altındaki kartın köşesi açıkta kalacak kadar kayık durur.
            <PlayingCard key={capture.card} card={capture.card} fly={`c:${capture.card}`} style={{ left: "calc(var(--card-w) * 0.5 + 6px)", top: 4 }} />
          )}
        </div>
        <span className={c.caption}>
          {capture?.pisti ? format(t.pistiShout, { n: capture.pisti }) : capture ? format(t.takes, { name: seats.names[capture.seat]! }) : view.pile.length > 0 ? format(t.pileCount, { n: view.pile.length }) : t.pileEmpty}
        </span>
      </div>
    </>
  );
  let status = "";
  if (canAct) status = top === null ? t.yourTurnEmpty : t.yourTurn;
  else if (view.turn !== null && !dealing) status = format(strings.tables.playing, { name: seats.names[view.turn]! });
  return (
    <CardTable
      view={view}
      seats={seats}
      settings={settings}
      hand={view.hand}
      legal={canAct ? view.hand : []}
      status={status}
      mine={canAct}
      starter={(view.dealer + 1) % view.players}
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
