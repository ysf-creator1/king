import { damaCount, damaSideOf, damaSteps, isDama, type DamaMove, type DamaStep, type DamaView } from "@king/games";
import { useMemo, useState } from "react";
import { motionScale } from "../../../game/motion";
import { format, strings } from "../../../i18n";
import { ReactionSlot } from "../../reactions/ReactionSlot";
import { Plate } from "../Plate";
import { ResignButton } from "../ResignButton";
import { SquareBoard, type SquareMotion } from "../squares/SquareBoard";
import { DamaPiece } from "../squares/pieces";
import q from "../squares/Squares.module.css";
import s from "../Tables.module.css";
import type { BoardProps } from "../types";
import { useHint } from "../useHint";

const t = strings.dama;
const name = (at: number) => String.fromCharCode(97 + (at & 7)) + (8 - (at >> 3));

/** Dama masası: taşa dokun, gideceği yere dokun (ya da sürükle). Alma zorunluysa yalnız alabilen taşlar yanar. */
export function DamaBoard({ view, seats, canAct, act, settings, say }: BoardProps<DamaView, DamaMove>) {
  const side = damaSideOf(view, view.me);
  const opponent = 1 - view.me;
  const steps = useMemo(() => (canAct ? damaSteps(view.board, side) : []), [canAct, view.board, side]);
  const mustTake = steps.length > 0 && steps[0]!.taken.length > 0;
  /** Seçili taşın şimdiye kadar gösterilen yolu (çok alışta ara kareler). */
  const [picked, setPicked] = useState<{ view: DamaView; path: readonly number[] } | null>(null);
  const path = picked?.view === view ? picked.path : [];
  const from = path[0] ?? null;
  const open = steps.filter((st) => path.every((at, i) => st.path[i] === at));
  const targets = new Set(from === null ? [] : open.flatMap((st) => st.path.slice(path.length)));
  const movable = new Set(steps.map((st) => st.path[0]!));
  const { hint, available, show } = useHint<DamaMove>("dama", view, "medium");

  const play = (step: DamaStep) => {
    setPicked(null);
    act({ type: "move", path: step.path });
  };
  const tap = (at: number) => {
    if (!canAct) return;
    if (targets.has(at)) {
      const through = open.filter((st) => st.path.indexOf(at, path.length) >= 0);
      const ending = through.filter((st) => st.path.at(-1) === at);
      // Tek yol kaldıysa ya da yollar burada bitiyorsa oynanır; yol ayrımında ara kare seçilir.
      const only = through.length === 1 ? through[0] : ending.length > 0 && ending.length === through.length ? ending[0] : undefined;
      if (only) return play(only);
      const next = through[0]!;
      return setPicked({ view, path: next.path.slice(0, next.path.indexOf(at, path.length) + 1) });
    }
    if (movable.has(at)) return setPicked({ view, path: [at] });
    setPicked(null);
    if (view.board[at]! * side > 0) say(mustTake ? t.mustTake : t.stuck);
  };

  const last = view.last;
  const motion = useMemo((): SquareMotion | null => {
    const event = view.events.findLast((e) => ["move", "take", "takeMany", "crown"].includes(e.type));
    if (!last || !event) return null;
    const foe = damaSideOf(view, last.seat) * -1;
    return { id: `${view.round}-${event.id}`, paths: [last.path], taken: last.taken.map((at) => ({ at, piece: foe })) };
  }, [last, view]);

  const chosen = path.at(-1) ?? null;
  const labelOf = (at: number) => {
    const p = view.board[at]!;
    const what = p === 0 ? t.empty : p * side > 0 ? (isDama(p) ? t.myKing : t.myMan) : isDama(p) ? t.theirKing : t.theirMan;
    const extra = targets.has(at) ? `, ${strings.tavla.canGo}` : movable.has(at) && from === null ? `, ${strings.tavla.canMove}` : at === from ? `, ${strings.tavla.picked}` : "";
    return `${name(at)}: ${what}${extra}`;
  };
  const plate = (seat: number) => {
    const color = damaSideOf(view, seat);
    const { men, kings } = damaCount(view.board, color);
    return (
      <Plate view={view} seats={seats} seat={seat} {...(view.rules.games > 1 ? { score: view.scores[seat]! } : {})}>
        <span className={q.line}>
          <span className={q.colorDot} data-color={color === 1 ? "white" : "black"} role="img" aria-label={color === 1 ? t.white : t.black} />
          {format(kings > 0 ? t.countKings : t.count, { n: men + kings, kings })}
        </span>
      </Plate>
    );
  };

  let status = "";
  if (canAct) status = mustTake ? format(t.takeNow, { n: steps[0]!.taken.length }) : from === null ? t.pick : t.pickTarget;
  else if (view.turn !== null) status = format(strings.tables.playing, { name: seats.names[view.turn]! });

  return (
    <>
      <div className={q.top}>{plate(opponent)}</div>
      <SquareBoard
        label={t.board}
        look="dama"
        cells={view.board}
        flipped={side === -1}
        scale={motionScale(settings)}
        motion={motion}
        marks={{
          last: last ? [last.path[0]!, last.path.at(-1)!] : [],
          selected: chosen,
          targets,
          // Alma zorunluyken alabilen taşlar hep yanar; öbür hamlelerde yalnız bilgi yazıları açıkken.
          movable: from === null && (mustTake || settings.infoTexts) ? movable : undefined,
          hint: hint?.type === "move" ? [hint.path[0]!, hint.path.at(-1)!] : undefined,
        }}
        renderPiece={(p) => <DamaPiece piece={p} />}
        labelOf={labelOf}
        onTap={tap}
        canDrag={(at) => movable.has(at)}
      />
      <div className={s.status}>
        {plate(view.me)}
        <ReactionSlot />
        <p className={[s.statusText, canAct ? s.statusMine : ""].join(" ")} role="status">
          {status}
        </p>
      </div>
      <div className={s.actions}>
        <ResignButton disabled={!canAct} onResign={() => act({ type: "resign" })} />
        {available && (
          <button type="button" className={s.small} disabled={!canAct} onClick={show}>
            {strings.tables.hint}
          </button>
        )}
      </div>
    </>
  );
}
