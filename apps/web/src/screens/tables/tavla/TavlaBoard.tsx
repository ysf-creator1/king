import { BAR, OFF, allTurns, applyStep, canDouble, closedOut, diceValues, mayHitRun, mustStay, nextSteps, pips, sumRoutes, type Side, type Step, type SumRoute, type TavlaMove, type TavlaView } from "@king/games";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { autoPassDelay, motionScale } from "../../../game/motion";
import { trainingActive } from "../../../game/training";
import { useGame } from "../../../game/useGame";
import { format, strings } from "../../../i18n";
import { Plate } from "../Plate";
import s from "../Tables.module.css";
import type { BoardProps } from "../types";
import b from "./Tavla.module.css";
import { chainSteps, motionDuration, useCheckerMotion, type CheckerPath } from "./useCheckerMotion";
import { ReactionSlot } from "../../reactions/ReactionSlot";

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
/** Toplam hedefin yazısı: "6+5"; çiftte "3×4" (üç kez 4). */
function routeLabel(route: SumRoute): string {
  const dice = route.steps.map((st) => st.die);
  return dice.every((d) => d === dice[0]) ? `${dice.length}×${dice[0]}` : dice.join("+");
}

/** Toplam hedefte iki hamle arası (ms, temel hızda; Normal'de ×2): pul ara haneye uğrar. */
const ROUTE_STEP = 300;
/** Zarın yuvarlanıp durması (ms, temel hızda): Tavla.module.css `.die` ile aynı. */
const DICE_SETTLE = 250;

export function TavlaBoard({ view, seats, canAct, act, settings, say }: BoardProps<AnyTavlaView, TavlaMove>) {
  const helps = useGame((st) => trainingActive(st.training));
  const cube = view.cube;
  const offer = cube?.offer ?? null;
  const answering = canAct && offer !== null && offer !== view.me;
  const opponent = 1 - view.me;
  const start = view.sides[view.me]!;
  const moving = canAct && offer === null && view.step === "move";
  const hitRun = mayHitRun(view.rules);
  const turns = useMemo(() => (moving ? allTurns(start, view.dice, hitRun) : []), [moving, start, view.dice, hitRun]);
  const [plan, setPlan] = useState<{ key: string; steps: Step[] }>({ key: "", steps: [] });
  const key = `${view.round}-${view.events.at(-1)?.id ?? 0}`;
  const done = useMemo(() => (plan.key === key ? plan.steps : []), [plan, key]);
  const [picked, setPicked] = useState<{ key: string; from: number } | null>(null);
  const side: Side = useMemo(() => done.reduce<Side>((at, step) => applyStep(at, step, hitRun) ?? at, start), [done, start, hitRun]);
  const options = moving ? nextSteps(turns, done) : [];
  const from = picked?.key === `${key}-${done.length}` ? picked.from : null;
  const targets = from === null ? [] : options.filter((o) => o.from === from);
  const targetOf = (point: number) => targets.find((o) => (point === OFF ? o.from - o.die <= 0 : o.from - o.die === point));
  // Toplam hedef: aynı pul iki (çiftte üç-dört) zarla tek dokunuşta.
  const routes = useMemo(() => (from === null ? [] : sumRoutes(turns, done, from)), [turns, done, from]);
  const routeOf = (point: number) => routes.find((r) => r.to === point);
  // Toplam hedefin kalan adımları sırayla oynanır: pul ara haneye uğrayıp devam eder.
  const [queue, setQueue] = useState<{ key: string; steps: readonly Step[] }>({ key: "", steps: [] });
  const pending = useMemo(() => (queue.key === key ? queue.steps : []), [queue, key]);
  const scale = motionScale(settings);
  useEffect(() => {
    if (pending.length === 0) return;
    const id = setTimeout(() => {
      setPlan((p) => ({ key, steps: [...(p.key === key ? p.steps : []), pending[0]!] }));
      setQueue({ key, steps: pending.slice(1) });
    }, ROUTE_STEP * scale);
    return () => clearTimeout(id);
  }, [pending, key, scale]);
  const movable = new Set(options.map((o) => o.from));
  const finished = moving && options.length === 0 && pending.length === 0;
  // Son zar oynandı: Ayarlar'da "Tamam ile onayla" kapalıysa sıra kısa süre sonra kendiliğinden geçer.
  const autoPass = finished && done.length > 0 && !settings.tavlaConfirm;
  const passDelay = autoPassDelay(settings);
  const actRef = useRef(act);
  useEffect(() => {
    actRef.current = act;
  });
  useEffect(() => {
    if (!autoPass) return;
    const id = setTimeout(() => actRef.current({ type: "play", steps: done }), passDelay);
    return () => clearTimeout(id);
  }, [autoPass, done, passDelay]);
  // Rakibin son hamlesi ben zarımı atana dek çerçeveli kalır.
  const recent = canAct && view.step !== "roll" ? [] : lastMoves(view);

  // Hareket: benim son adımım ya da rakibin son hamlesi kayarak görünür.
  const boardRef = useRef<HTMLDivElement>(null);
  const lastStep = done.at(-1);
  const opEvent = view.events.findLast((e) => e.type === "move" || e.type === "hit");
  const motion = useMemo((): { id: string; paths: CheckerPath[] } => {
    if (lastStep) return { id: `${key}-${done.length}-${lastStep.from}-${lastStep.die}`, paths: chainSteps([lastStep], (p) => (p === BAR ? "bar" : p), "me") };
    if (opEvent && opEvent.seat !== view.me && typeof opEvent.value === "string") {
      const steps = opEvent.value.split(" ").map((part) => {
        const [f, d] = part.split("/").map(Number) as [number, number];
        return { from: f, die: d };
      });
      return { id: `e${opEvent.id}`, paths: chainSteps(steps, (p) => (p === BAR ? "bar" : 25 - p), "op") };
    }
    return { id: "", paths: [] };
  }, [lastStep, key, done.length, opEvent, view.me]);
  useCheckerMotion(boardRef, motion.id, motion.paths, scale);

  // Rakibin pulları yerine oturana kadar sıra bana geçmiş görünmez; zarım durmadan oynanabilir haneler yanmaz.
  const rollEvent = view.events.findLast((e) => e.type === "roll" || e.type === "opening");
  const waitFor = (() => {
    if (motion.id.startsWith("e")) return { id: motion.id, ms: motionDuration(motion.paths, scale) };
    if (rollEvent && rollEvent.seat === view.me && view.dice.length > 0) return { id: `r${rollEvent.id}`, ms: DICE_SETTLE * scale };
    return { id: "", ms: 0 };
  })();
  const [settled, setSettled] = useState(waitFor.id);
  useEffect(() => {
    if (waitFor.id === settled) return;
    const timer = setTimeout(() => setSettled(waitFor.id), waitFor.ms);
    return () => clearTimeout(timer);
  }, [waitFor.id, waitFor.ms, settled]);
  const settling = waitFor.id !== settled && waitFor.ms > 0;
  // Kalan zar yalnız vur-kaç yasağı yüzünden oynanmıyorsa nedeni yazılır.
  const heldByHit = (() => {
    if (!finished || !side.stay) return false;
    const left = diceValues(view.dice);
    for (const d of done) left.splice(left.indexOf(d.die), 1);
    return left.some((die) => side.stay!.some((point) => mustStay(side, point) && applyStep({ me: side.me, op: side.op }, { from: point, die }) !== null));
  })();
  const opSettling = settling && waitFor.id.startsWith("e");
  const diceSettling = settling && !opSettling;

  // Rakibin zarları, ben zarımı atana dek masada kalır (gerçek tavladaki gibi).
  const heldDice = view.dice.length === 0 && rollEvent && rollEvent.seat !== view.me && typeof rollEvent.value === "string" ? rollEvent.value.split("-").map(Number) : null;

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

  const playRoute = (route: SumRoute) => {
    setPlan({ key, steps: [...done, route.steps[0]!] });
    setQueue({ key, steps: route.steps.slice(1) });
    setPicked(null);
  };
  const tap = (point: number) => {
    if (!moving || pending.length > 0) return;
    const target = from === null ? undefined : targetOf(point);
    if (target) {
      setPlan({ key, steps: [...done, target] });
      setPicked(null);
      return;
    }
    const route = from === null ? undefined : routeOf(point);
    if (route) {
      playRoute(route);
      return;
    }
    if (movable.has(point)) setPicked({ key: `${key}-${done.length}`, from: point });
    else {
      setPicked(null);
      if (mustStay(side, point) && done.length < diceValues(view.dice).length) say(t.hitStays);
    }
  };
  const undo = () => {
    setPlan({ key, steps: done.slice(0, -1) });
    setQueue({ key, steps: [] });
    setPicked(null);
  };

  /** Ekran okuyucu ve test için: buradan oynanabilir / buraya gidilebilir / seçili. */
  const hintOf = (point: number) => {
    const route = targetOf(point) ? undefined : routeOf(point);
    if (targetOf(point)) return `, ${t.canGo}`;
    if (route) return `, ${format(t.canGoSum, { dice: routeLabel(route) })}`;
    return movable.has(point) && from === null ? `, ${t.canMove}` : point === from ? `, ${t.picked}` : "";
  };
  const pointLabel = (point: number) => {
    const mine = side.me[point]!;
    const theirs = side.op[25 - point]!;
    const what = mine > 0 ? format(t.mine, { n: mine }) : theirs > 0 ? format(t.theirs, { n: theirs }) : t.empty;
    return `${format(t.point, { n: point })}: ${what}${hintOf(point)}`;
  };

  const stack = (n: number, owner: "me" | "op", top: boolean, step = 17.5) =>
    Array.from({ length: Math.min(n, SHOWN) }, (_, i) => (
      <span key={i} className={[b.checker, b[owner]].join(" ")} data-owner={owner} style={{ [top ? "top" : "bottom"]: `${i * step}%` } as CSSProperties} data-n={i === SHOWN - 1 && n > SHOWN ? n : undefined} />
    ));

  // Plakanın alt satırı: pulun rengi, toplanan pul ve kalan yol; küp ondaysa "· Küp ×2".
  const cubeLine = (seat: number, off: number, road: readonly number[]) => {
    const text = `${format(t.off, { n: off })} · ${format(t.pips, { n: pips(road) })}`;
    return cube && cube.owner === seat ? `${text} · ${format(t.cubeOwned, { n: cube.value })}` : text;
  };
  const chip = (owner: "me" | "op") => <span className={[b.chip, b[owner]].join(" ")} role="img" aria-label={owner === "me" ? t.yourColor : t.theirColor} />;

  let status: string;
  const before = opponentTurn(view, seats.names[opponent]!);
  if (opSettling) status = format(strings.tables.playing, { name: seats.names[opponent]! });
  else if (answering) status = format(t.offered, { name: seats.names[opponent]!, n: cube!.value * 2, lose: cube!.value });
  else if (offer === view.me) status = format(t.waitAnswer, { name: seats.names[opponent]! });
  else if (canAct && view.step === "roll" && closedOut(view.sides[opponent]!)) status = format(t.closedRoll, { name: seats.names[opponent]! });
  else if (canAct && view.step === "roll") status = before ? `${before}. ${t.roll}` : t.roll;
  else if (finished) status = heldByHit ? t.hitStays : autoPass ? t.autoDone : t.done;
  else if (moving && from === null && side.me[BAR]! > 0) status = t.pickBar;
  else if (moving && pending.length > 0) status = t.routing;
  else if (moving) status = from === null ? t.pick : routes.length > 0 && helps ? t.pickTargetSum : t.pickTarget;
  else if (view.turn === opponent && closedOut(start)) status = format(t.closedWait, { name: seats.names[opponent]! });
  else if (view.turn !== null) status = format(strings.tables.playing, { name: seats.names[view.turn]! });
  else status = "";

  return (
    <>
      <div className={b.top}>
        <Plate view={view} seats={seats} seat={opponent} score={format(t.score, { n: view.scores[opponent]!, of: view.rules.matchTo })}>
          <span className={b.line}>
            {chip("op")}
            {cubeLine(opponent, side.op[OFF]!, side.op)}
          </span>
        </Plate>
      </div>

      <div ref={boardRef} className={b.board} role="group" aria-label={t.board} data-fan>
        {Array.from({ length: 24 }, (_, i) => i + 1).map((point) => {
          const top = point > 12;
          const col = column(point);
          const mine = side.me[point]!;
          const theirs = side.op[25 - point]!;
          const target = targetOf(point) !== undefined;
          const route = target ? undefined : routeOf(point);
          return (
            <button
              key={point}
              type="button"
              className={[b.point, top ? b.upper : b.lower, col % 2 === 0 ? b.dark : "", target ? b.target : "", route ? b.sumTarget : "", point === from ? b.from : "", movable.has(point) && from === null && !diceSettling ? b.movable : "", recent.includes(point) ? b.recent : ""].join(" ")}
              // Sağdan: toplama yeri (1,4 birim), 7. sütundan sonra kırık sütunu (1 birim).
              style={{ right: `calc(var(--u) * ${1.4 + col - 1 + (col > 6 ? 1 : 0)})` }}
              aria-label={pointLabel(point)}
              data-point={point}
              data-row={top ? "upper" : "lower"}
              onClick={() => tap(point)}
            >
              <span className={b.triangle} />
              <span className={b.pointNo} aria-hidden="true">
                {point}
              </span>
              {mine > 0 ? stack(mine, "me", top) : stack(theirs, "op", top)}
              {route && (
                <span className={b.sumBadge} aria-hidden="true">
                  {routeLabel(route)}
                </span>
              )}
            </button>
          );
        })}
        <button type="button" data-point="bar" className={[b.bar, movable.has(BAR) && from === null && !diceSettling ? b.movable : "", from === BAR ? b.from : ""].join(" ")} aria-label={format(t.bar, { mine: side.me[BAR]!, theirs: side.op[BAR]! }) + hintOf(BAR)} onClick={() => tap(BAR)}>
          {stack(side.op[BAR]!, "op", true, 8)}
          {stack(side.me[BAR]!, "me", false, 8)}
        </button>
        <button type="button" className={[b.tray, targetOf(OFF) ? b.target : routeOf(OFF) ? b.sumTarget : ""].join(" ")} aria-label={format(t.tray, { mine: side.me[OFF]!, theirs: side.op[OFF]! }) + hintOf(OFF)} onClick={() => tap(OFF)}>
          <span className={b.trayCount} data-n={side.op[OFF]! > 0 ? side.op[OFF] : ""} />
          <span className={b.trayCount} data-n={side.me[OFF]! > 0 ? side.me[OFF] : ""} />
        </button>
        {cube && (
          <span className={b.cube} data-owner={cube.owner === null ? "none" : cube.owner === view.me ? "me" : "op"} aria-hidden="true">
            {cube.value}
          </span>
        )}
        {heldDice && (
          <div key={`h${rollEvent!.id}`} className={[b.dice, b.diceOp, b.held].join(" ")} role="img" aria-label={format(t.dice, { dice: heldDice.join(" ve ") })}>
            {heldDice.map((d, i) => (
              <Die key={i} value={d} used={!opSettling} />
            ))}
          </div>
        )}
        {view.dice.length > 0 && (
          <div key={view.events.findLast((e) => e.type === "roll" || e.type === "opening")?.id ?? 0} className={[b.dice, view.turn !== view.me ? b.diceOp : ""].join(" ")} role="img" aria-label={format(t.dice, { dice: view.dice.join(" ve ") })}>
            {usedDice.map((d, i) => (
              <Die key={i} value={d.v} used={d.used} />
            ))}
          </div>
        )}
      </div>

      <div className={s.status}>
        <Plate view={view} seats={seats} seat={view.me} score={format(t.score, { n: view.scores[view.me]!, of: view.rules.matchTo })}>
          <span className={b.line}>
            {chip("me")}
            {cubeLine(view.me, side.me[OFF]!, side.me)}
          </span>
        </Plate>
        <ReactionSlot className={b.statusSlot} />
        <p className={[s.statusText, canAct ? s.statusMine : ""].join(" ")} role="status">
          {status}
        </p>
      </div>


      <div className={[s.actions, b.actions].join(" ")}>
        <ReactionSlot className={b.actionSlot} />
        {moving && done.length > 0 && (
          <button type="button" className={s.small} onClick={undo}>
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
            {canDouble(view) && !opSettling && (
              <button type="button" className={s.small} onClick={() => act({ type: "double" })}>
                {format(t.double, { n: cube!.value * 2 })}
              </button>
            )}
            <button type="button" className={[s.main, opSettling ? s.idle : ""].join(" ")} disabled={opSettling} onClick={() => act({ type: "roll" })}>
              {t.rollButton}
            </button>
          </>
        ) : targets.length > 0 || routes.length > 0 ? (
          // Haneler dar (≈ 24 px): seçili pulun gidebileceği yerler büyük düğme olarak da sunulur.
          <>
            {targets.map((o, i) => (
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
            ))}
            {routes.map((r) => (
              <button key={`r${r.to}`} type="button" className={[s.main, b.sumButton].join(" ")} onClick={() => playRoute(r)}>
                {r.to === OFF ? format(t.bearOff, { die: routeLabel(r) }) : format(t.moveTo, { n: r.to, die: routeLabel(r) })}
              </button>
            ))}
          </>
        ) : (
          <button type="button" className={[s.main, moving ? "" : s.idle].join(" ")} disabled={!finished} onClick={() => act({ type: "play", steps: done })}>
            {t.confirm}
          </button>
        )}
      </div>
    </>
  );
}
