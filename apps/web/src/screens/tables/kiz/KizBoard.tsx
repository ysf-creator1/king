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
import { ReactionSlot } from "../../reactions/ReactionSlot";

const t = strings.kiz;
const POINTS = [1, 2, 3, 4, 5, 6];

/** Bir oyuncunun evi: altı hane; kapalı pullar yatık disk, açılanlar dik pul. Sıra bendeyken zarın gösterdiği haneye dokunulur. */
function Home({ home, owner, name, lit, onPlay }: { home: KizHome; owner: "me" | "op"; name: string; lit: readonly number[]; onPlay?: (point: number) => void }) {
  return (
    <div className={k.home} role="group" aria-label={name}>
      {POINTS.map((point) => {
        const closed = home.closed[point]!;
        const open = home.open[point]!;
        const label = format(t.point, { n: point, closed, open });
        const tappable = onPlay !== undefined && lit.includes(point);
        const body = (
          <>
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
          </>
        );
        return tappable ? (
          <button
            key={point}
            type="button"
            className={[k.point, k.tap].join(" ")}
            data-lit
            aria-label={format(isClosed(home) ? t.openHere : t.collectHere, {
              n: point,
            })}
            onClick={() => onPlay(point)}
          >
            {body}
          </button>
        ) : (
          <div key={point} className={k.point} data-lit={lit.includes(point) || undefined} role="img" aria-label={label}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

/** Zarın yuvarlanıp durması (ms, temel hızda): Tavla.module.css `.die` ile aynı. */
const DICE_SETTLE = 250;

/** Atılan zarlardan oynananlar soluk görünür. */
function usedDice(dice: readonly number[], left: readonly number[], current: boolean): boolean[] {
  if (!current) return dice.map(() => true);
  const rest = [...left];
  const double = dice.length === 2 && dice[0] === dice[1];
  return dice.map((d) => {
    if (double) return rest.length === 0;
    const i = rest.indexOf(d);
    if (i < 0) return true;
    rest.splice(i, 1);
    return false;
  });
}

/** Kız tavlası masası: iki ev, son zar. Oyuncu zarı atar, sonra zarın sayısındaki haneye dokunup pulu kendisi açar ya da toplar. */
export function KizBoard({ view, seats, canAct, act, settings }: BoardProps<KizView, KizMove>) {
  const opponent = 1 - view.me;
  // Zar durana dek haneler dokunulmaz (gerçek masadaki sıra: önce zar durur, sonra pul oynanır).
  const scale = motionScale(settings);
  const rollId = view.events.findLast((e) => e.type === "roll")?.id ?? 0;
  const [settled, setSettled] = useState(rollId);
  const settling = settled !== rollId && scale > 0;
  useEffect(() => {
    if (settled === rollId) return;
    const timer = setTimeout(() => setSettled(rollId), DICE_SETTLE * scale);
    return () => clearTimeout(timer);
  }, [settled, rollId, scale]);
  const mine = view.homes[view.me]!;
  const theirs = view.homes[opponent]!;
  const roll = view.lastRoll;
  const playing = canAct && view.left.length > 0;
  const myTaps = playing && !settling ? view.playable : [];
  const lit = (seat: number) => (roll && roll.seat === seat && !settling && view.turn === seat ? view.playable : []);
  const play = (die: number) => act({ type: "play", die });
  const line = (home: KizHome) => (isClosed(home) ? format(t.closedLeft, { n: home.closed.reduce((a, c) => a + c, 0) }) : format(t.offCount, { n: home.off }));
  let status = "";
  if (playing) status = isClosed(mine) ? t.tapOpen : t.tapOff;
  else if (canAct) status = t.roll;
  else if (view.turn !== null)
    status = format(view.left.length > 0 ? t.playing : t.rolling, {
      name: seats.names[view.turn]!,
    });
  const rollText = roll
    ? format(roll.seat === view.me ? t.youRolled : t.rolled, {
        name: seats.names[roll.seat]!,
        dice: roll.dice.join("-"),
      })
    : "";
  const used = roll ? usedDice(roll.dice, view.left, view.turn === roll.seat) : [];
  const first = view.playable[0];
  return (
    <>
      <div className={b.top}>
        <Plate
          view={view}
          seats={seats}
          seat={opponent}
          score={format(strings.tavla.score, {
            n: view.scores[opponent]!,
            of: view.rules.matchTo,
          })}
        >
          <span className={b.line}>{line(theirs)}</span>
        </Plate>
      </div>
      <div className={k.board} data-solid data-board>
        <Home home={theirs} owner="op" name={format(t.homeOf, { name: seats.names[opponent]! })} lit={lit(opponent)} />
        <div className={k.middle}>
          {roll && (
            <div key={rollId} className={k.dice} role="img" aria-label={rollText}>
              {roll.dice.map((d, i) => (
                <Die key={i} value={d} used={used[i]!} />
              ))}
            </div>
          )}
          <span className={k.caption}>{settling ? "" : rollText}</span>
        </div>
        <Home home={mine} owner="me" name={t.yourHome} lit={myTaps.length > 0 ? myTaps : lit(view.me)} onPlay={myTaps.length > 0 ? play : undefined} />
      </div>
      <div className={s.status}>
        <Plate
          view={view}
          seats={seats}
          seat={view.me}
          score={format(strings.tavla.score, {
            n: view.scores[view.me]!,
            of: view.rules.matchTo,
          })}
        >
          <span className={b.line}>{line(mine)}</span>
        </Plate>
        <ReactionSlot />
        <p className={[s.statusText, canAct ? s.statusMine : ""].join(" ")} role="status">
          {status}
        </p>
      </div>
      <div className={s.actions}>
        {playing && first !== undefined ? (
          <button type="button" className={[s.main, settling ? s.idle : ""].join(" ")} disabled={settling} onClick={() => play(first)}>
            {format(isClosed(mine) ? t.openButton : t.collectButton, {
              n: first,
            })}
          </button>
        ) : (
          <button type="button" className={[s.main, canAct && !settling ? "" : s.idle].join(" ")} disabled={!canAct || settling} onClick={() => act({ type: "roll" })}>
            {strings.tavla.rollButton}
          </button>
        )}
      </div>
    </>
  );
}
