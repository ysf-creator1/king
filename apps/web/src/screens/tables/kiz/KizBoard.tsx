import { isClosed, type KizHome, type KizMove, type KizView } from "@king/games";
import { useEffect, useState } from "react";
import { motionScale } from "../../../game/motion";
import { format, strings } from "../../../i18n";
import { Plate } from "../Plate";
import s from "../Tables.module.css";
import { Die } from "../tavla/TavlaBoard";
import b from "../tavla/Tavla.module.css";
import type { BoardProps } from "../types";
import k from "./Kiz.module.css";

const t = strings.kiz;
const POINTS = [1, 2, 3, 4, 5, 6];

/** Bir oyuncunun evi: altı hane; kapalı pullar yatık disk, açılanlar dik pul. */
function Home({ home, owner, name, lit }: { home: KizHome; owner: "me" | "op"; name: string; lit: readonly number[] }) {
  return (
    <div className={k.home} role="group" aria-label={name}>
      {POINTS.map((point) => {
        const closed = home.closed[point]!;
        const open = home.open[point]!;
        return (
          <div key={point} className={k.point} data-lit={lit.includes(point) || undefined} role="img" aria-label={format(t.point, { n: point, closed, open })}>
            <span className={k.number} aria-hidden="true">
              {point}
            </span>
            <span className={k.stack} aria-hidden="true">
              {Array.from({ length: open }, (_, i) => (
                <span key={`o${i}`} className={[k.open, b[owner]].join(" ")} />
              ))}
              {Array.from({ length: closed }, (_, i) => (
                <span key={`c${i}`} className={[k.closed, b[owner]].join(" ")} />
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Zarın yuvarlanıp durması (ms, temel hızda): Tavla.module.css `.die` ile aynı. */
const DICE_SETTLE = 250;

/** Kız tavlası masası: iki ev, son zar, Zar at. Oyuncunun seçimi yok. */
export function KizBoard({ view, seats, canAct, act, settings }: BoardProps<KizView, KizMove>) {
  const opponent = 1 - view.me;
  // Zar durana dek ev eski hâliyle görünür; sonra pullar açılır ya da toplanır (gerçek masadaki sıra).
  const scale = motionScale(settings);
  const rollId = view.events.findLast((e) => e.type === "roll")?.id ?? 0;
  const [shown, setShown] = useState({ id: rollId, homes: view.homes });
  const settling = shown.id !== rollId && scale > 0;
  useEffect(() => {
    if (shown.id === rollId) return;
    const timer = setTimeout(() => setShown({ id: rollId, homes: view.homes }), DICE_SETTLE * scale);
    return () => clearTimeout(timer);
  }, [shown.id, rollId, view.homes, scale]);
  const homes = settling ? shown.homes : view.homes;
  const mine = homes[view.me]!;
  const theirs = homes[opponent]!;
  const roll = view.lastRoll;
  const lit = (seat: number) => (roll && roll.seat === seat && !settling ? roll.dice : []);
  const line = (home: KizHome) => (isClosed(home) ? format(t.closedLeft, { n: home.closed.reduce((a, c) => a + c, 0) }) : format(t.offCount, { n: home.off }));
  let status = "";
  if (canAct) status = isClosed(mine) ? t.rollOpen : t.rollOff;
  else if (view.turn !== null) status = format(t.rolling, { name: seats.names[view.turn]! });
  const rollText = roll ? format(roll.seat === view.me ? t.youRolled : t.rolled, { name: seats.names[roll.seat]!, dice: roll.dice.join("-") }) : "";
  return (
    <>
      <div className={b.top}>
        <Plate view={view} seats={seats} seat={opponent} score={format(strings.tavla.score, { n: view.scores[opponent]!, of: view.rules.matchTo })}>
          <span className={b.line}>{line(theirs)}</span>
        </Plate>
      </div>
      <div className={k.board}>
        <Home home={theirs} owner="op" name={format(t.homeOf, { name: seats.names[opponent]! })} lit={lit(opponent)} />
        <div className={k.middle}>
          {roll && (
            <div key={rollId} className={k.dice} role="img" aria-label={rollText}>
              {roll.dice.map((d, i) => (
                <Die key={i} value={d} used={false} />
              ))}
            </div>
          )}
          <span className={k.caption}>{settling ? "" : rollText}</span>
        </div>
        <Home home={mine} owner="me" name={t.yourHome} lit={lit(view.me)} />
      </div>
      <div className={s.status}>
        <Plate view={view} seats={seats} seat={view.me} score={format(strings.tavla.score, { n: view.scores[view.me]!, of: view.rules.matchTo })}>
          <span className={b.line}>{line(mine)}</span>
        </Plate>
        <p className={[s.statusText, canAct ? s.statusMine : ""].join(" ")} role="status">
          {status}
        </p>
      </div>
      <div className={s.actions}>
        <button type="button" className={[s.main, canAct && !settling ? "" : s.idle].join(" ")} disabled={!canAct || settling} onClick={() => act({ type: "roll" })}>
          {strings.tavla.rollButton}
        </button>
      </div>
    </>
  );
}
