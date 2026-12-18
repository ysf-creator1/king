import type { PapazMove, PapazView } from "@king/games";
import { CardBack } from "../../../components/CardBack";
import { cardName, format, strings } from "../../../i18n";
import { CardTable } from "../cards/CardTable";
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
  let news = "";
  if (last && view.got) news = format(last.pair === null ? t.gotKept : t.gotPair, { card: cardName(view.got), name: seats.names[last.from]! });
  else if (last && view.lost) news = format(t.lost, { card: cardName(view.lost), name: seats.names[last.to]! });
  let status = "";
  if (canAct && target !== null) status = format(t.yourTurn, { name: seats.names[target]! });
  else if (drawer !== null && target !== null) status = format(t.drawing, { name: seats.names[drawer]!, from: target === view.me ? t.fromYou : seats.names[target]! });
  // Son çekişte benden ya da bana geçen kart: durum yazısının başında kalır.
  if (news) status = status ? `${news}. ${status}` : news;
  const panel =
    target === null ? null : (
      <div className={p.cards} role="group" aria-label={format(t.handOf, { name: seats.names[target]!, n: count })}>
        {Array.from({ length: count }, (_, i) => (
          <button key={i} type="button" className={p.card} disabled={!canAct} aria-label={format(t.pick, { n: i + 1 })} onClick={() => act({ type: "draw", index: i })}>
            <CardBack />
          </button>
        ))}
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
      illegal={() => (canAct ? t.pickHint : strings.okey.notYourTurn)}
      onPlay={() => undefined}
      say={say}
    />
  );
}
