import { BAR, OFF, allTurns, applyStep, canAskResign, canDouble, canResign, closedOut, diceValues, isHitRun, mayHitRun, nextSteps, pips, resignPoints, sumRoutes, type Side, type Step, type SumRoute, type TavlaMove, type TavlaView } from "@king/games";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";
import { autoPassDelay, motionScale } from "../../../game/motion";
import { trainingActive } from "../../../game/training";
import { useGame } from "../../../game/useGame";
import { format, strings } from "../../../i18n";
import { ReactionSlot } from "../../reactions/ReactionSlot";
import { Plate } from "../Plate";
import { UndoIcon } from "../../../components/icons";
import { Ending } from "./Ending";
import { Flag, ResignCard, ResignSheet } from "./Resign";
import r from "./Resign.module.css";
import s from "../Tables.module.css";
import type { BoardProps } from "../types";
import { barWidth, barX, columnX, diceSpot, geometry, pointAt, spot, type Geometry } from "./layout";
import { paintBoard } from "./paint";
import { SKINS, skinVars } from "./skins";
import { Stage, type StageLook } from "./Stage";
import b from "./Tavla.module.css";

const t = strings.tavla;
type AnyTavlaView = TavlaView<{ readonly matchTo: number }>;

/** Parmak bu kadar (px) gidince pul sürüklenir; zarı savurmak için daha uzun çekiş. */
const DRAG_START = 7;
const THROW_START = 24;
/** Sürüklenen pul parmağın altında kalmasın. */
const FINGER_LIFT = 26;

/** Parmakla başlayan iş: zar atma ya da pul sürükleme. */
type Gesture = { readonly x: number; readonly y: number } & ({ readonly kind: "roll" } | { readonly kind: "piece"; readonly from: number; moved: boolean });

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

/** Rakibin son hamlesinde pulunun kaldığı haneler (benim numaramla), olaydan okunur. */
function lastMoves(view: AnyTavlaView, side: Side): number[] {
  const event = view.events.findLast((e) => e.type === "move" || e.type === "hit");
  if (!event || event.seat === view.me || typeof event.value !== "string") return [];
  const landed = event.value.split(" ").map((part) => {
    const [from, die] = part.split("/").map(Number) as [number, number];
    return from - die;
  });
  return [...new Set(landed)].filter((to) => to > 0 && side.op[to]! > 0).map((to) => 25 - to);
}

/** Toplam hedefin yazısı: "6+5"; çiftte "3×4" (üç kez 4). */
function routeLabel(steps: readonly Step[]): string {
  const dice = steps.map((st) => st.die);
  return dice.every((d) => d === dice[0]) ? `${dice.length}×${dice[0]}` : dice.join("+");
}

/** Bir puldan varılabilecek yerler: tek zarla ve aynı pulla birden çok zarla. */
interface Reach {
  readonly singles: readonly Step[];
  readonly routes: readonly SumRoute[];
}
const landOf = ({ from, die }: Step) => Math.max(OFF, from - die);
const NOWHERE: Reach = { singles: [], routes: [] };

/** Dilimin biçimi, tabandan uca bir kenarı (yarım en ve boy, 0–1): düz üçgen ya da çinideki lale (`paint.ts` ile aynı eğri). */
const STRAIGHT: readonly (readonly [number, number])[] = [[1, 0], [0, 1]];
const TULIP = Array.from({ length: 13 }, (_, i): readonly [number, number] => {
  const k = i / 12;
  const r = 1 - k;
  return [r ** 3 + 3 * r * r * k + 0.66 * r * k * k, 1.5 * r * r * k + 1.86 * r * k * k + k ** 3];
});

/** Işıklı dilim: ucu tahtanın ortasına bakar. */
function beamStyle(g: Geometry, point: number, tulip: boolean): CSSProperties {
  const low = point <= 12;
  const edge = tulip ? TULIP : STRAIGHT;
  const corner = (side: 1 | -1) => (([half, up]: readonly [number, number]) => `${50 + side * 50 * half}% ${(low ? 1 - up : up) * 100}%`);
  return {
    left: columnX(g, point) - g.unit * 0.45,
    width: g.unit * 0.9,
    height: g.point,
    top: low ? g.top + g.field - g.point : g.top,
    clipPath: `polygon(${[...edge.map(corner(-1)), ...edge.toReversed().map(corner(1))].join(",")})`,
  };
}

/** Pulun gideceği yer: ışıklı dilim (pulların altında), hayalet pul, halka ve iki zarla gidilende "6+5" etiketi. */
function Target({ g, side, to, steps, show, tulip }: { g: Geometry; side: Side; to: number; steps: readonly Step[]; show: "ghost" | "glow" | "both"; tulip: boolean }) {
  const sum = steps.length > 1;
  const two = sum ? b.two : "";
  if (to === OFF) {
    const { x, y, w, h } = g.trays[0];
    return (
      <>
        <span className={[b.trayRing, two].join(" ")} style={{ left: x, top: y, width: w, height: h }} />
        <span className={b.tag} style={{ left: x + w / 2, top: y + h / 2 }}>
          {sum ? routeLabel(steps) : t.collect}
        </span>
      </>
    );
  }
  const foe = side.op[25 - to]! > 0;
  const mine = side.me[to]!;
  const at = spot(g, 0, to, foe ? 0 : mine, foe ? 1 : mine + 1);
  const place = { left: at.x - at.w / 2, top: at.y - at.h / 2, width: at.w, height: at.h };
  return (
    <>
      {show !== "ghost" && <span className={[b.beam, two].join(" ")} style={beamStyle(g, to, tulip)} />}
      {show !== "glow" && <span className={b.ghost} style={place} />}
      {show !== "glow" && <span className={[b.ring, two].join(" ")} style={place} />}
      {sum && (
        <span className={b.tag} style={{ left: Math.max(24, Math.min(g.w - 24, at.x)), top: to <= 12 ? g.top + g.field - g.point - 9 : g.top + g.point + 9 }}>
          {routeLabel(steps)}
        </span>
      )}
    </>
  );
}

/**
 * Tavla tahtası (tek oyun ve turnuva; turnuvada küp de vardır). Altta benim evim (sağ alt). Zemini tuval
 * çizer (`paint.ts`), pulları ve zarları `Stage` oynatır; dokunma yerleri ve ekran okuyucu metni düğmelerdedir.
 */
export function TavlaBoard({ view, seats, canAct, act, settings, say }: BoardProps<AnyTavlaView, TavlaMove>) {
  const helps = useGame((st) => trainingActive(st.training));
  const cube = view.cube;
  const offer = cube?.offer ?? null;
  const answering = canAct && offer !== null && offer !== view.me;
  const opponent = 1 - view.me;
  const start = view.sides[view.me]!;
  const moving = canAct && offer === null && view.step === "move";
  const hitRun = mayHitRun(view.rules);
  const oneTap = settings.tavlaMoves === "oneTap";
  const scale = motionScale(settings);
  const turns = useMemo(() => (moving ? allTurns(start, view.dice, hitRun) : []), [moving, start, view.dice, hitRun]);
  const [plan, setPlan] = useState<{ key: string; steps: Step[] }>({ key: "", steps: [] });
  const lastEvent = view.events.at(-1)?.id ?? 0;
  const key = `${view.round}-${lastEvent}`;
  const done = useMemo(() => (plan.key === key ? plan.steps : []), [plan, key]);
  const side: Side = useMemo(() => done.reduce<Side>((at, step) => applyStep(at, step, hitRun) ?? at, start), [done, start, hitRun]);
  const options = useMemo(() => (moving ? nextSteps(turns, done) : []), [moving, turns, done]);
  const [picked, setPicked] = useState<{ key: string; from: number } | null>(null);
  /** Parmağın altındaki pul: basılıyken ya da sürüklenirken gidebileceği yerler görünür. */
  const [pressed, setPressed] = useState<number | null>(null);
  const [smallFirst, setSmallFirst] = useState("");

  // Yeni olay sahnede oynanana kadar (zar durana, pul yerine oturana) sıra bana geçmiş görünmez.
  const [settledId, setSettledId] = useState(lastEvent);
  const settling = settledId !== lastEvent;
  const opSettling = settling && view.events.some((e) => e.id > settledId && e.seat !== view.me);

  const chosen = picked?.key === `${key}-${done.length}` ? picked.from : null;
  const from = pressed ?? chosen;
  const reachOf = (point: number): Reach => ({ singles: options.filter((o) => o.from === point), routes: sumRoutes(turns, done, point) });
  const reach = from === null ? NOWHERE : reachOf(from);
  const targetOf = (point: number) => reach.singles.find((o) => landOf(o) === point);
  const routeOf = (point: number) => reach.routes.find((r) => r.to === point);
  const movable = useMemo(() => new Set(settling ? [] : options.map((o) => o.from)), [settling, options]);
  const finished = moving && options.length === 0;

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

  // ---- Tahtanın boyu ve zemini ----
  const boardRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [geo, setGeo] = useState(() => geometry(0, 0));
  useLayoutEffect(() => {
    const board = boardRef.current!;
    const measure = () => {
      const text = Number.parseFloat(getComputedStyle(board).getPropertyValue("--table-text")) || 1;
      setGeo((g) => (g.w === board.clientWidth && g.h === board.clientHeight ? g : geometry(board.clientWidth, board.clientHeight, text)));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(board);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => paintBoard(canvasRef.current!, geo, SKINS[settings.tavlaSkin]), [geo, settings.tavlaSkin]);

  // ---- Sahne: pullar ve zarlar ----
  const layerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const look = useMemo(
    (): StageLook => ({
      geo,
      scale,
      sound: settings.sound,
      air: settings.tavlaMoves !== "slide",
      dice: settings.tavlaDice,
      nameOf: (big, small) => (settings.tavlaNames ? (t.diceNames[`${big}${small}` as keyof typeof t.diceNames] ?? null) : null),
    }),
    [geo, scale, settings.sound, settings.tavlaMoves, settings.tavlaDice, settings.tavlaNames],
  );
  const lookRef = useRef(look);
  useLayoutEffect(() => {
    const stage = new Stage(layerRef.current!, lookRef.current, setSettledId);
    stageRef.current = stage;
    return () => stage.destroy();
  }, []);
  useLayoutEffect(() => {
    lookRef.current = look;
    stageRef.current!.setLook(look);
  }, [look]);
  const rolled = view.dice.length === 0 || view.step !== "move" ? null : view.turn === view.me ? 0 : 1;
  useLayoutEffect(() => {
    stageRef.current!.update({ events: view.events, me: view.me, key, done, side, rolled, dice: view.dice });
  }, [view.events, view.me, key, done, side, rolled, view.dice]);
  // Sonuç kesinleşti: kaybeden cevap verene dek oyun bekler. Erken biten oyunda (mars duyurusu yoksa) yazı özete kadar durur.
  const ending = view.ending;
  const asking = ending?.answer === null;
  const showEnding = ending !== null && !settling && (asking || (ending.answer === "concede" && ending.kind === "won" && ending.seat !== view.me));
  // Pes teklifi: alan cevap verene dek oyun bekler. Rakip pes edince zafer özete kadar durur (marsın kendi duyurusu var).
  const resign = view.resign;
  const resignAsked = resign?.answer === null;
  const showResign = resign !== null && !settling && (resignAsked || (resign.answer === "yes" && resign.seat !== view.me && resign.kind === "won"));
  const [resignOpen, setResignOpen] = useState("");
  const mayResign = canAct && canResign(view) && !settling;
  const canRoll = canAct && !asking && !resignAsked && offer === null && view.step === "roll" && !settling;
  const mayDouble = canDouble(view);
  useLayoutEffect(() => {
    stageRef.current!.mark(from === null ? movable : new Set(), from);
  }, [movable, from]);
  useLayoutEffect(() => {
    stageRef.current!.wait(canRoll);
  }, [canRoll]);

  // Tek dokunuşta önce büyük zar oynanır; zarlara dokununca küçük öne geçer.
  const mayOrder = oneTap && moving && !settling && done.length === 0 && view.dice[0] !== view.dice[1];
  const small = Math.min(...view.dice);
  const big = Math.max(...view.dice);
  const bigFirst = smallFirst !== key;

  // Kalan zar yalnız vur-kaç yasağı yüzünden oynanmıyorsa nedeni yazılır.
  const diceLeft = diceValues(view.dice);
  for (const d of done) diceLeft.splice(diceLeft.indexOf(d.die), 1);
  const blockedRun = (point: number) => diceLeft.some((die) => isHitRun(side, { from: point, die }) && applyStep({ me: side.me, op: side.op }, { from: point, die }) !== null);
  const heldByHit = finished && (side.stay?.some(blockedRun) ?? false);

  // Masadaki zar: atılan, ya da ben atana dek duran rakip zarı.
  const rollEvent = view.events.findLast((e) => e.type === "roll" || e.type === "opening");
  const diceOnTable = view.dice.length > 0 ? view.dice : rollEvent && rollEvent.seat !== view.me ? String(rollEvent.value).split("-") : [];

  const play = (steps: readonly Step[]) => {
    setPlan({ key, steps: [...done, ...steps] });
    setPicked(null);
  };
  const tap = (point: number) => {
    if (!moving || settling) return;
    if (oneTap && movable.has(point)) {
      const { singles } = reachOf(point);
      play([singles.reduce((a, o) => (o.die > a.die === bigFirst ? o : a))]);
      return;
    }
    const target = chosen === null ? undefined : targetOf(point);
    const steps = target ? [target] : chosen === null ? undefined : routeOf(point)?.steps;
    if (steps) play(steps);
    else if (movable.has(point)) setPicked({ key: `${key}-${done.length}`, from: point });
    else {
      setPicked(null);
      if (blockedRun(point)) say(t.hitStays);
    }
  };
  const undo = () => {
    setPlan({ key, steps: done.slice(0, -1) });
    setPicked(null);
  };

  // ---- Parmak: zarı savur, fincanı salla, pulu sürükle ----
  const gesture = useRef<Gesture | null>(null);
  /** Parmakla biten işten sonra gelen `click` hamle sayılmaz. */
  const skipClick = useRef(false);
  const at = (e: PointerEvent) => {
    const box = boardRef.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const capture = (e: PointerEvent) => boardRef.current!.setPointerCapture?.(e.pointerId);
  const pointerDown = (e: PointerEvent) => {
    skipClick.current = false;
    if (gesture.current || e.button > 0) return;
    const p = at(e);
    if (canRoll) {
      // Katlama hakkım varken yalnız zarlardan (fincandan) tutunca atılır: yanlış dokunuş katlamayı kaçırmasın.
      const near = diceSpot(geo, 0, 0, 1);
      if (mayDouble && Math.hypot(p.x - near.x, p.y - near.y) > geo.die * 2) return;
      gesture.current = { kind: "roll", ...p };
      capture(e);
      if (settings.tavlaDice === "cup") stageRef.current!.shake(true);
      return;
    }
    const point = pointAt(geo, p.x, p.y);
    if (!moving || !movable.has(point)) return;
    gesture.current = { kind: "piece", from: point, moved: false, ...p };
    if (oneTap) setPressed(point);
  };
  const pointerMove = (e: PointerEvent) => {
    const g = gesture.current;
    if (g?.kind !== "piece") return;
    const p = at(e);
    if (!g.moved) {
      if (Math.hypot(p.x - g.x, p.y - g.y) < DRAG_START) return;
      if (!stageRef.current!.grab(g.from)) {
        endGesture();
        return;
      }
      g.moved = true;
      capture(e);
      setPicked(null);
      setPressed(g.from);
    }
    stageRef.current!.drag(p.x, p.y - (e.pointerType === "touch" ? FINGER_LIFT : 0));
  };
  const endGesture = () => {
    gesture.current = null;
    setPressed(null);
    stageRef.current!.shake(false);
  };
  const pointerUp = (e: PointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    endGesture();
    const p = at(e);
    if (g.kind === "roll") {
      skipClick.current = true;
      if (!canRoll) return;
      const pull = { x: p.x - g.x, y: p.y - g.y };
      if (settings.tavlaDice === "cup") throwCup();
      else {
        if (Math.hypot(pull.x, pull.y) > THROW_START) stageRef.current!.throwFrom(p, pull);
        act({ type: "roll" });
      }
      return;
    }
    if (!g.moved) return;
    skipClick.current = true;
    const { singles, routes } = reachOf(g.from);
    const stepsTo = (point: number): readonly Step[] | undefined => {
      const single = singles.find((o) => landOf(o) === point);
      return single ? [single] : routes.find((r) => r.to === point)?.steps;
    };
    // Önce pulun durduğu yer, olmazsa parmağın yeri.
    const lifted = p.y - (e.pointerType === "touch" ? FINGER_LIFT : 0);
    const steps = moving ? (stepsTo(pointAt(geo, p.x, lifted)) ?? stepsTo(pointAt(geo, p.x, p.y))) : undefined;
    stageRef.current!.drop(steps !== undefined);
    if (steps) play(steps);
  };
  const pointerCancel = () => {
    const g = gesture.current;
    if (!g) return;
    endGesture();
    if (g.kind === "piece" && g.moved) stageRef.current!.drop(false);
  };
  const pointerLeave = () => {
    if (gesture.current?.kind === "piece" && !gesture.current.moved) endGesture();
  };
  /** Fincan dökülür: zarlar durduğu yerden saçılır. */
  const throwCup = () => {
    const from = diceSpot(geo, 0, 0, 1);
    stageRef.current!.throwFrom({ x: from.x, y: from.y - 20 }, { x: -1, y: 0.5 });
    act({ type: "roll" });
  };
  const rollNow = () => (settings.tavlaDice === "cup" ? throwCup() : act({ type: "roll" }));
  const clickCapture = (e: MouseEvent) => {
    if (skipClick.current) e.stopPropagation();
    skipClick.current = false;
  };

  /** Ekran okuyucu ve test için: buradan oynanabilir / buraya gidilebilir / seçili. */
  const hintOf = (point: number) => {
    if (targetOf(point)) return `, ${t.canGo}`;
    const route = routeOf(point);
    if (route) return `, ${format(t.canGoSum, { dice: routeLabel(route.steps) })}`;
    return point === from ? `, ${t.picked}` : movable.has(point) && from === null ? `, ${t.canMove}` : "";
  };
  const pointLabel = (point: number) => {
    const mine = side.me[point]!;
    const theirs = side.op[25 - point]!;
    const what = mine > 0 ? format(t.mine, { n: mine }) : theirs > 0 ? format(t.theirs, { n: theirs }) : t.empty;
    return `${format(t.point, { n: point })}: ${what}${hintOf(point)}`;
  };

  // Rakibin son oynadığı pullar ben zarımı atana dek halkalı kalır.
  const recent = settling || (canAct && view.step !== "roll") ? [] : lastMoves(view, start);

  // Plakanın alt satırı: pulun rengi, toplanan pul ve kalan yol; küp ondaysa "· Küp ×2".
  const cubeLine = (seat: number, off: number, road: readonly number[]) => {
    const text = `${format(t.off, { n: off })} · ${format(t.pips, { n: pips(road) })}`;
    return cube && cube.owner === seat ? `${text} · ${format(t.cubeOwned, { n: cube.value })}` : text;
  };
  const vars = skinVars(settings.tavlaSkin);
  const chip = (owner: "me" | "op") => <span className={b.chip} data-owner={owner} style={vars} role="img" aria-label={owner === "me" ? t.yourColor : t.theirColor} />;

  const status = ((): string => {
    const name = seats.names[opponent]!;
    const before = opponentTurn(view, name);
    if (opSettling) return format(strings.tables.playing, { name });
    if (asking) return ending.seat === view.me ? "" : format(t.ending.waiting, { name });
    if (resignAsked) return resign.seat === view.me ? "" : format(t.resign.waiting, { name });
    if (answering) return format(t.offered, { name, n: cube!.value * 2, lose: cube!.value });
    if (offer === view.me) return format(t.waitAnswer, { name });
    if (canAct && view.step === "roll") {
      if (closedOut(view.sides[opponent]!)) return format(t.closedRoll, { name });
      const how = t.rollHow[settings.tavlaDice];
      return before ? `${before}. ${how}` : how;
    }
    if (finished) return heldByHit ? t.hitStays : autoPass ? t.autoDone : t.done;
    if (moving && chosen === null) return side.me[BAR]! > 0 ? t.pickBar : oneTap ? t.pickOneTap : t.pick;
    if (moving) return reach.routes.length > 0 && helps ? t.pickTargetSum : t.pickTarget;
    if (view.turn === opponent && closedOut(start)) return format(t.closedWait, { name });
    return view.turn === null ? "" : format(strings.tables.playing, { name: seats.names[view.turn]! });
  })();

  const undoable = moving && done.length > 0;
  /** Seçili pulun gidebileceği yerler düğme olarak da duruyor. */
  const choosing = chosen !== null && !oneTap && pressed === null;
  const middle = geo.top + geo.field / 2;
  const cubeShift = cube === null || cube.owner === null ? 0 : (cube.owner === view.me ? 0.42 : -0.42) * geo.field;
  const tray = geo.trays[0];
  const tulip = SKINS[settings.tavlaSkin].ground === "tile";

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

      <div
        ref={boardRef}
        className={b.board}
        style={vars}
        role="group"
        aria-label={t.board}
        data-fan
        data-skin={settings.tavlaSkin}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={pointerCancel}
        onPointerLeave={pointerLeave}
        onClickCapture={clickCapture}
      >
        <canvas ref={canvasRef} className={b.ground} aria-hidden="true" />
        <div className={b.marks} aria-hidden="true">
          {recent.map((point) => {
            const n = side.op[25 - point]!;
            const top = spot(geo, 1, 25 - point, n - 1, n);
            return <span key={point} className={b.recent} style={{ left: top.x - top.w / 2, top: top.y - top.h / 2, width: top.w, height: top.h }} />;
          })}
          {reach.singles.map((o) => (
            <Target key={o.die} g={geo} side={side} to={landOf(o)} steps={[o]} show={settings.tavlaTargets} tulip={tulip} />
          ))}
          {reach.routes.map((r) => (
            <Target key={`r${r.to}`} g={geo} side={side} to={r.to} steps={r.steps} show={settings.tavlaTargets} tulip={tulip} />
          ))}
        </div>
        <div ref={layerRef} aria-hidden="true" />
        {Array.from({ length: 24 }, (_, i) => i + 1).map((point) => {
          const top = point > 12;
          return (
            <button
              key={point}
              type="button"
              className={b.point}
              style={{ left: columnX(geo, point) - geo.unit / 2, width: geo.unit, top: top ? geo.top - geo.strip : middle, height: geo.field / 2 + geo.strip }}
              aria-label={pointLabel(point)}
              data-point={point}
              data-row={top ? "upper" : "lower"}
              onClick={() => tap(point)}
            >
              <span className={b.pointNo} style={{ height: geo.strip }} aria-hidden="true">
                {point}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          data-point="bar"
          className={b.point}
          style={{ left: barX(geo) - barWidth(geo) / 2, width: barWidth(geo), top: geo.top, height: geo.field }}
          aria-label={format(t.bar, { mine: side.me[BAR]!, theirs: side.op[BAR]! }) + hintOf(BAR)}
          onClick={() => tap(BAR)}
        />
        <button
          type="button"
          className={b.point}
          style={{ left: tray.x, width: tray.w, top: tray.y, height: tray.h }}
          aria-label={format(t.tray, { mine: side.me[OFF]!, theirs: side.op[OFF]! }) + hintOf(OFF)}
          onClick={() => tap(OFF)}
        />
        {mayOrder && (
          <button
            type="button"
            className={[b.point, b.order].join(" ")}
            style={{ left: diceSpot(geo, 0, 0, 1).x - geo.die * 1.3, width: geo.die * 2.6, top: middle - geo.die * 0.7, height: geo.die * 1.4 }}
            aria-label={format(t.diceFirst, { n: bigFirst ? big : small, other: bigFirst ? small : big })}
            onClick={() => {
              setSmallFirst(bigFirst ? key : "");
              stageRef.current!.order(bigFirst ? small : big);
            }}
          />
        )}
        {cube && (
          <span className={b.cube} style={{ left: barX(geo), top: middle + cubeShift }} aria-hidden="true">
            {cube.value}
          </span>
        )}
        {diceOnTable.length > 0 && <span className={b.diceText} role="img" aria-label={format(t.dice, { dice: diceOnTable.join(" ve ") })} />}
      </div>

      <div className={[s.status, b.mine].join(" ")}>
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

      {showEnding && (
        <Ending ending={ending} mine={ending.seat === view.me} name={seats.names[opponent]!} still={scale === 0} sound={settings.sound} onAnswer={(type) => act({ type })} />
      )}

      {showResign && <ResignCard resign={resign} me={view.me} name={seats.names[opponent]!} still={scale === 0} sound={settings.sound} onAnswer={(type) => act({ type })} />}

      {mayResign && resignOpen === key && (
        <ResignSheet
          name={seats.names[opponent]!}
          lose={resignPoints(view, view.me)}
          win={resignPoints(view, opponent)}
          refused={!canAskResign(view)}
          onPick={(type) => {
            setResignOpen("");
            act({ type });
          }}
          onClose={() => setResignOpen("")}
        />
      )}

      <div className={[s.actions, b.actions, undoable && !choosing ? b.withUndo : ""].join(" ")}>
        <ReactionSlot className={b.actionSlot} />
        {undoable && (
          <button type="button" className={[s.small, choosing ? "" : b.undo].join(" ")} onClick={undo}>
            {!choosing && <UndoIcon size={22} />}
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
        ) : canAct && !asking && !resignAsked && offer === null && view.step === "roll" ? (
          <>
            {mayResign && (
              <button type="button" className={[s.small, r.open].join(" ")} aria-haspopup="dialog" onClick={() => setResignOpen(key)}>
                <Flag size={24} />
                {strings.tables.resign}
              </button>
            )}
            {mayDouble && !settling && (
              <button type="button" className={s.small} onClick={() => act({ type: "double" })}>
                {format(t.double, { n: cube!.value * 2 })}
              </button>
            )}
            <button type="button" className={[s.main, settling ? s.idle : ""].join(" ")} disabled={settling} onClick={rollNow}>
              {t.rollButton}
            </button>
          </>
        ) : choosing ? (
          // Haneler dar (≈ 24 px): seçili pulun gidebileceği yerler büyük düğme olarak da sunulur.
          <>
            {reach.singles.map((o) => (
              <button key={o.die} type="button" className={[s.main, b.targetButton].join(" ")} onClick={() => play([o])}>
                {o.from - o.die <= 0 ? format(t.bearOff, { die: o.die }) : format(t.moveTo, { n: o.from - o.die, die: o.die })}
              </button>
            ))}
            {reach.routes.map((r) => (
              <button key={`r${r.to}`} type="button" className={[s.main, b.targetButton, b.sumButton].join(" ")} onClick={() => play(r.steps)}>
                {r.to === OFF ? format(t.bearOff, { die: routeLabel(r.steps) }) : format(t.moveTo, { n: r.to, die: routeLabel(r.steps) })}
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
