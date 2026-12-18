import { BAR, OFF, allTurns, applyStep, canDouble, nextSteps, type Side, type Step, type TavlaMove, type TavlaView } from "@king/games";
import { useMemo, useState, type CSSProperties } from "react";
import { format, strings } from "../../../i18n";
import { Plate } from "../Plate";
import s from "../Tables.module.css";
import type { BoardProps } from "../types";
import b from "./Tavla.module.css";

const t = strings.tavla;
type AnyTavlaView = TavlaView<{ readonly matchTo: number }>;
const SHOWN = 5;

/** Hanenin ekrandaki sütunu (sağdan): 1–12 alt sıra sağdan sola, 13–24 üst sıra soldan sağa. */
const column = (point: number) => (point <= 12 ? point : 25 - point);

/** Rakibin son turu tek cümle: "Mert 5-3 attı, pulunu kırdı". Yalnız sıra bana geçtiyse. */
function opponentTurn(view: AnyTavlaView, name: string): string | null {
  const events = view.events;
  const last = events.findLast((e) => e.seat !== view.me && ["move", "hit", "noMove", "noMoveBar"].includes(e.type));
  if (!last || events.at(-1)!.id !== last.id) return null;
  const roll = events.findLast((e) => e.id < last.id && e.seat === last.seat && (e.type === "roll" || e.type === "opening"));
  const dice = last.type === "noMove" || last.type === "noMoveBar" ? String(last.value) : roll ? String(roll.value) : "";
  const text = { move: t.theyMoved, hit: t.theyHit, noMove: t.theyStuck, noMoveBar: t.theyStuck }[last.type as "move"]!;
  return format(text, { name, dice });
}

/** Rakibin son hamlesinin vardığı haneler (benim numaramla), olaydan okunur. */
function lastMoves(view: AnyTavlaView): number[] {
  const event = view.events.findLast((e) => e.type === "move" || e.type === "hit");
  if (!event || event.seat === view.me || typeof event.value !== "string") return [];
  return event.value.split(" ").map((part) => {
    const [from, die] = part.split("/").map(Number) as [number, number];
    const to = from - die;
    return to <= 0 ? -1 : 25 - to;
  });
}

export function Die({ value, used }: { value: number; used: boolean }) {
  const dots: Record<number, [number, number][]> = {
    1: [[2, 2]],
    2: [[1, 1], [3, 3]],
    3: [[1, 1], [2, 2], [3, 3]],
    4: [[1, 1], [1, 3], [3, 1], [3, 3]],
    5: [[1, 1], [1, 3], [2, 2], [3, 1], [3, 3]],
    6: [[1, 1], [1, 2], [1, 3], [3, 1], [3, 2], [3, 3]],
  };
  return (
    <svg className={[b.die, used ? b.used : ""].join(" ")} viewBox="0 0 4 4" aria-hidden="true">
      <rect x="0.1" y="0.1" width="3.8" height="3.8" rx="0.7" />
      {dots[value]!.map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="0.38" />
      ))}
    </svg>
  );
}

/** Tavla tahtası: altta benim evim (sağ alt), sağda toplanan pullar, ortada kırık pullar. */
/** Tek oyun ve turnuva tavlası ortak: turnuvada küp düğmeleri de çıkar. */
export function TavlaBoard({ view, seats, canAct, act }: BoardProps<AnyTavlaView, TavlaMove>) {
  const cube = view.cube;
  const offer = cube?.offer ?? null;
  const answering = canAct && offer !== null && offer !== view.me;
  const opponent = 1 - view.me;
  const start = view.sides[view.me]!;
  const moving = canAct && offer === null && view.step === "move";
  const turns = useMemo(() => (moving ? allTurns(start, view.dice) : []), [moving, start, view.dice]);
  const [plan, setPlan] = useState<{ key: string; steps: Step[] }>({ key: "", steps: [] });
  const key = `${view.round}-${view.events.at(-1)?.id ?? 0}`;
  const done = useMemo(() => (plan.key === key ? plan.steps : []), [plan, key]);
  const [picked, setPicked] = useState<{ key: string; from: number } | null>(null);
  const side: Side = useMemo(() => done.reduce<Side>((at, step) => applyStep(at, step) ?? at, start), [done, start]);
  const options = moving ? nextSteps(turns, done) : [];
  const from = picked?.key === `${key}-${done.length}` ? picked.from : null;
  const targets = from === null ? [] : options.filter((o) => o.from === from);
  const targetOf = (point: number) => targets.find((o) => (point === OFF ? o.from - o.die <= 0 : o.from - o.die === point));
  const movable = new Set(options.map((o) => o.from));
  const finished = moving && options.length === 0;
  const recent = canAct ? [] : lastMoves(view);

  const usedDice = (() => {
    const left = done.map((d) => d.die);
    const values = view.dice.length === 2 && view.dice[0] === view.dice[1] ? [...view.dice, ...view.dice] : [...view.dice];
    return values.map((v) => {
      const at = left.indexOf(v);
      if (at === -1) return { v, used: false };
      left.splice(at, 1);
      return { v, used: true };
    });
  })();

  const tap = (point: number) => {
    if (!moving) return;
    const target = from === null ? undefined : targetOf(point);
    if (target) {
      setPlan({ key, steps: [...done, target] });
      setPicked(null);
      return;
    }
    if (movable.has(point)) setPicked({ key: `${key}-${done.length}`, from: point });
    else setPicked(null);
  };
  const undo = () => {
    setPlan({ key, steps: done.slice(0, -1) });
    setPicked(null);
  };

  /** Ekran okuyucu ve test için: buradan oynanabilir / buraya gidilebilir / seçili. */
  const hintOf = (point: number) => (targetOf(point) ? `, ${t.canGo}` : movable.has(point) && from === null ? `, ${t.canMove}` : point === from ? `, ${t.picked}` : "");
  const pointLabel = (point: number) => {
    const mine = side.me[point]!;
    const theirs = side.op[25 - point]!;
    const what = mine > 0 ? format(t.mine, { n: mine }) : theirs > 0 ? format(t.theirs, { n: theirs }) : t.empty;
    return `${format(t.point, { n: point })}: ${what}${hintOf(point)}`;
  };

  const stack = (n: number, owner: "me" | "op", top: boolean, step = 17.5) =>
    Array.from({ length: Math.min(n, SHOWN) }, (_, i) => (
      <span key={i} className={[b.checker, b[owner]].join(" ")} style={{ [top ? "top" : "bottom"]: `${i * step}%` } as CSSProperties} data-n={i === SHOWN - 1 && n > SHOWN ? n : undefined} />
    ));

  // Plakanın alt satırı: toplanan pul; küp ondaysa "· Küp ×2".
  const cubeLine = (seat: number, off: number) => {
    const text = format(t.off, { n: off });
    return cube && cube.owner === seat ? `${text} · ${format(t.cubeOwned, { n: cube.value })}` : text;
  };

  let status: string;
  const before = opponentTurn(view, seats.names[opponent]!);
  if (answering) status = format(t.offered, { name: seats.names[opponent]!, n: cube!.value * 2, lose: cube!.value });
  else if (offer === view.me) status = format(t.waitAnswer, { name: seats.names[opponent]! });
  else if (canAct && view.step === "roll") status = before ? `${before}. ${t.roll}` : t.roll;
  else if (finished) status = t.done;
  else if (moving && from === null && side.me[BAR]! > 0) status = t.pickBar;
  else if (moving) status = from === null ? t.pick : t.pickTarget;
  else if (view.turn !== null) status = format(strings.tables.playing, { name: seats.names[view.turn]! });
  else status = "";

  return (
    <>
      <div className={b.top}>
        <Plate view={view} seats={seats} seat={opponent} score={format(t.score, { n: view.scores[opponent]!, of: view.rules.matchTo })}>
          <span className={b.line}>{cubeLine(opponent, side.op[OFF]!)}</span>
        </Plate>
      </div>

      <div className={b.board} role="group" aria-label={t.board} data-fan>
        {Array.from({ length: 24 }, (_, i) => i + 1).map((point) => {
          const top = point > 12;
          const col = column(point);
          const mine = side.me[point]!;
          const theirs = side.op[25 - point]!;
          const target = targetOf(point) !== undefined;
          return (
            <button
              key={point}
              type="button"
              className={[b.point, top ? b.upper : b.lower, col % 2 === 0 ? b.dark : "", target ? b.target : "", point === from ? b.from : "", movable.has(point) && from === null ? b.movable : "", recent.includes(point) ? b.recent : ""].join(" ")}
              // Sağdan: toplama yeri (1,4 birim), 7. sütundan sonra kırık sütunu (1 birim).
              style={{ right: `calc(var(--u) * ${1.4 + col - 1 + (col > 6 ? 1 : 0)})` }}
              aria-label={pointLabel(point)}
              onClick={() => tap(point)}
            >
              <span className={b.triangle} />
              {mine > 0 ? stack(mine, "me", top) : stack(theirs, "op", top)}
            </button>
          );
        })}
        <button type="button" className={[b.bar, movable.has(BAR) && from === null ? b.movable : "", from === BAR ? b.from : ""].join(" ")} aria-label={format(t.bar, { mine: side.me[BAR]!, theirs: side.op[BAR]! }) + hintOf(BAR)} onClick={() => tap(BAR)}>
          {stack(side.op[BAR]!, "op", true, 8)}
          {stack(side.me[BAR]!, "me", false, 8)}
        </button>
        <button type="button" className={[b.tray, targetOf(OFF) ? b.target : ""].join(" ")} aria-label={format(t.tray, { mine: side.me[OFF]!, theirs: side.op[OFF]! }) + hintOf(OFF)} onClick={() => tap(OFF)}>
          <span className={b.trayCount} data-n={side.op[OFF]! > 0 ? side.op[OFF] : ""} />
          <span className={b.trayCount} data-n={side.me[OFF]! > 0 ? side.me[OFF] : ""} />
        </button>
        {view.dice.length > 0 && (
          <div className={b.dice} role="img" aria-label={format(t.dice, { dice: view.dice.join(" ve ") })}>
            {usedDice.map((d, i) => (
              <Die key={i} value={d.v} used={d.used} />
            ))}
          </div>
        )}
      </div>

      <div className={s.status}>
        <Plate view={view} seats={seats} seat={view.me} score={format(t.score, { n: view.scores[view.me]!, of: view.rules.matchTo })}>
          <span className={b.line}>{cubeLine(view.me, side.me[OFF]!)}</span>
        </Plate>
        <p className={[s.statusText, canAct ? s.statusMine : ""].join(" ")} role="status">
          {status}
        </p>
      </div>


      <div className={s.actions}>
        {moving && (
          <button type="button" className={s.small} disabled={done.length === 0} onClick={undo}>
            {t.undo}
          </button>
        )}
        {answering ? (
          <>
            <button type="button" className={s.small} onClick={() => act({ type: "drop" })}>
              {format(t.drop, { n: cube!.value })}
            </button>
            <button type="button" className={s.main} onClick={() => act({ type: "take" })}>
              {format(t.take, { n: cube!.value * 2 })}
            </button>
          </>
        ) : canAct && offer === null && view.step === "roll" ? (
          <>
            {canDouble(view) && (
              <button type="button" className={s.small} onClick={() => act({ type: "double" })}>
                {format(t.double, { n: cube!.value * 2 })}
              </button>
            )}
            <button type="button" className={s.main} onClick={() => act({ type: "roll" })}>
              {t.rollButton}
            </button>
          </>
        ) : targets.length > 0 ? (
          // Haneler dar (≈ 24 px): seçili pulun gidebileceği yerler büyük düğme olarak da sunulur.
          targets.map((o, i) => (
            <button
              key={`${o.die}-${i}`}
              type="button"
              className={s.main}
              onClick={() => {
                setPlan({ key, steps: [...done, o] });
                setPicked(null);
              }}
            >
              {o.from - o.die <= 0 ? format(t.bearOff, { die: o.die }) : format(t.moveTo, { n: o.from - o.die, die: o.die })}
            </button>
          ))
        ) : (
          <button type="button" className={s.main} disabled={!finished} onClick={() => act({ type: "play", steps: done })}>
            {t.confirm}
          </button>
        )}
      </div>
    </>
  );
}
