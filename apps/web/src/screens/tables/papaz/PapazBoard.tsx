import type { PapazMove, PapazView } from "@king/games";
import { CardBack } from "../../../components/CardBack";
import { cardName, format, strings } from "../../../i18n";
import { CardTable } from "../cards/CardTable";
import type { FlightHints } from "../../../components/flight/plan";
import type { BoardProps } from "../types";
import p from "./Papaz.module.css";

const t = strings.papaz;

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
  const flights: FlightHints = {
    origin: (key) => (last && view.got === key.slice(2) ? { anchor: "center", faceDown: true } : null),
    dest: (key) => {
      if (!last) return null;
      if (view.lost === key.slice(2)) return { anchor: `seat-${last.to}`, faceDown: true };
      return last.to === view.me && last.pair !== null ? { anchor: "center" } : null;
    },
    extra:
      last && lastEvent && last.from !== view.me && last.to !== view.me
        ? [
            {
              id: `pz-${lastEvent.id}`,
              from: `seat-${last.from}`,
              to: `seat-${last.to}`,
              kind: "card" as const,
            },
          ]
        : last && lastEvent && last.to === view.me && last.pair !== null
          ? [
              {
                id: `pz-${lastEvent.id}`,
                from: `seat-${last.from}`,
                to: "center",
                kind: "card" as const,
              },
            ]
          : [],
  };
  let news = "";
  if (last && view.got)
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
      plateLine={plateLine}
      panel={panel}
      flights={flights}
      illegal={() => (canAct ? t.pickHint : strings.okey.notYourTurn)}
      onPlay={() => undefined}
      say={say}
    />
  );
}
