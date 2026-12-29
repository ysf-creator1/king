import type { CardId } from "@king/engine";
import type { PapazMove, PapazView } from "@king/games";
import { useState } from "react";
import { CardBack } from "../../../components/CardBack";
import { PlayingCard } from "../../../components/PlayingCard";
import { cardName, format, strings } from "../../../i18n";
import { CardTable } from "../cards/CardTable";
import type { FlightHints } from "../../../components/flight/plan";
import type { BoardProps } from "../types";
import p from "./Papaz.module.css";

const t = strings.papaz;

interface ShownPair {
  readonly id: number;
  readonly round: number;
  readonly from: number;
  readonly to: number;
  readonly drawn: CardId;
  readonly mate: CardId;
}

/** Atılan son çift el bitene dek ortada açık kalır (sonraki çekişler onu silmez). */
function useLastPair(view: PapazView, eventId: number): ShownPair | null {
  const paired = view.lastDraw?.paired;
  const now: ShownPair | null =
    view.lastDraw && paired && paired.length === 2
      ? { id: eventId, round: view.round, from: view.lastDraw.from, to: view.lastDraw.to, drawn: paired[0]!, mate: paired[1]! }
      : null;
  const [kept, setKept] = useState<ShownPair | null>(now);
  if (now !== null && now.id !== kept?.id) setKept(now);
  if (now === null && kept !== null && kept.round !== view.round) setKept(null);
  return now ?? (kept !== null && kept.round === view.round ? kept : null);
}

/** Papaz Kimde masası: ortada sıradakinin kapalı kartları; sıra bendeyse birine dokunup çekerim. */
export function PapazBoard({ view, seats, canAct, act, settings, say }: BoardProps<PapazView, PapazMove>) {
  const target = view.target;
  const count = target === null ? 0 : view.handCounts[target]!;
  const drawer = view.turn;
  const plateLine = (seat: number) => (view.out.includes(seat) ? t.out : format(t.cards, { n: view.handCounts[seat]! }));
  const last = view.lastDraw;
  // Çekilen kart çekenin kutusuna kapalı gider; bana geleni veren kutudan gelir, elimde açılır.
  // Çift çıkınca iki kart ortaya atılır.
  const lastEvent = view.events.findLast((e) => e.type === "draw" || e.type === "pair");
  const pair = useLastPair(view, lastEvent?.id ?? 0);
  const fresh = pair !== null && last !== null && last.paired?.[0] === pair.drawn;
  const flights: FlightHints = {
    // Yavaş: hangi kartın kimden gelip hangisiyle eşleştiği izlenebilsin.
    slow: 1.6,
    origin: (key) => {
      if (!last) return null;
      const card = key.slice(2);
      // Çifti ben çektiysem kart ortadaki kapalı kartlardan, başkası çektiyse verenin elinden gelir;
      // eşi çekenin elinden çıkar (benim elimdeyse kendiliğinden kayar).
      if (fresh && card === pair.drawn) return last.to === view.me ? { anchor: "center", faceDown: true } : { anchor: `seat-${last.from}`, faceDown: true };
      if (fresh && card === pair.mate) return { anchor: `seat-${last.to}`, faceDown: true };
      if (view.got === card) return { anchor: "center", faceDown: true };
      return null;
    },
    dest: (key) => (last && view.lost === key.slice(2) ? { anchor: `seat-${last.to}`, faceDown: true } : null),
    extra:
      last && lastEvent && last.pair === null && last.from !== view.me && last.to !== view.me
        ? [
            {
              id: `pz-${lastEvent.id}`,
              from: `seat-${last.from}`,
              to: `seat-${last.to}`,
              kind: "card" as const,
            },
          ]
        : [],
  };
  const pairText =
    pair === null
      ? ""
      : format(pair.to === view.me ? t.pairMine : pair.from === view.me ? t.pairFromMe : t.pairOther, {
          name: seats.names[pair.to === view.me ? pair.from : pair.to]!,
          from: seats.names[pair.from]!,
          card: cardName(pair.drawn),
          mate: cardName(pair.mate),
        });
  const pairView = pair && (
    <div className={p.pair}>
      <div
        className={p.pairCards}
        data-zone="pairs"
        role="img"
        aria-label={format(t.pairLabel, { card: cardName(pair.drawn), mate: cardName(pair.mate) })}
      >
        <span className={p.pairCard}>
          <PlayingCard card={pair.drawn} fly={`c:${pair.drawn}`} />
          <span aria-hidden="true">{t.pairDrawn}</span>
        </span>
        <span className={p.pairCard}>
          <PlayingCard card={pair.mate} fly={`c:${pair.mate}`} />
          <span aria-hidden="true">{t.pairMate}</span>
        </span>
      </div>
      <p className={p.pairText}>{pairText}</p>
    </div>
  );
  let news = "";
  if (last && last.pair !== null) news = "";
  else if (last && view.got)
    news = format(last.pair === null ? t.gotKept : t.gotPair, {
      card: cardName(view.got),
      name: seats.names[last.from]!,
    });
  else if (last && view.lost)
    news = format(t.lost, {
      card: cardName(view.lost),
      name: seats.names[last.to]!,
    });
  let status = "";
  if (canAct && target !== null) status = format(t.yourTurn, { name: seats.names[target]! });
  else if (drawer !== null && target !== null)
    status = format(t.drawing, {
      name: seats.names[drawer]!,
      from: target === view.me ? t.fromYou : seats.names[target]!,
    });
  // Son çekişte benden ya da bana geçen kart: durum yazısının başında kalır.
  if (news) status = status ? `${news}. ${status}` : news;
  // Çekeceğim elin kapalı kartları yalnız sıra bendeyken ortada açılır; başkaları çekerken
  // kartlar oyuncuların ellerinin yanında uçar.
  const panel =
    target === null || !canAct ? null : (
      <div className={p.pick}>
        {pairView}
        <p className={p.pickTitle}>{format(t.handOf, { name: seats.names[target]!, n: count })}</p>
        <div className={p.cards} role="group" aria-label={format(t.handOf, { name: seats.names[target]!, n: count })}>
          {Array.from({ length: count }, (_, i) => (
            <button
              key={i}
              type="button"
              className={p.card}
              disabled={!canAct}
              aria-label={format(t.pick, { n: i + 1 })}
              onClick={() => act({ type: "draw", index: i })}
            >
              <CardBack />
            </button>
          ))}
        </div>
      </div>
    );
  return (
    <CardTable
      view={view}
      seats={seats}
      settings={settings}
      hand={view.hand}
      legal={[]}
      status={status}
      mine={canAct}
      starter={view.starter}
      plateLine={plateLine}
      panel={panel}
      center={pairView ?? undefined}
      flights={flights}
      illegal={() => (canAct ? t.pickHint : strings.okey.notYourTurn)}
      onPlay={() => undefined}
      say={say}
    />
  );
}
