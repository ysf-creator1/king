import { chessSideOf, kingAt, legalChess, positionOf, squareName, startChess, type ChessMove, type SatrancMove, type SatrancView } from "@king/games";
import { useMemo, useState } from "react";
import { motionScale } from "../../../game/motion";
import { format, strings } from "../../../i18n";
import { ReactionSlot } from "../../reactions/ReactionSlot";
import { Plate } from "../Plate";
import { ResignButton } from "../ResignButton";
import { SquareBoard, type SquareMotion } from "../squares/SquareBoard";
import { ChessPiece } from "../squares/pieces";
import q from "../squares/Squares.module.css";
import s from "../Tables.module.css";
import type { BoardProps } from "../types";
import { useHint } from "../useHint";

const t = strings.satranc;
const VALUE = [0, 1, 3, 3, 5, 9, 0];

/** Bir tarafın kaybettiği taşlar (terfi edenler piyon sayılmaz): değerliden değersize. */
function lost(board: readonly number[], side: number): number[] {
  const out: number[] = [];
  const start = startChess();
  for (let kind = 5; kind >= 1; kind--) {
    const n = start.filter((p) => p === kind * side).length - board.filter((p) => p === kind * side).length;
    for (let i = 0; i < n; i++) out.push(kind * side);
  }
  return out;
}
const worth = (board: readonly number[], side: number) => board.reduce((sum, p) => sum + (p * side > 0 ? VALUE[Math.abs(p)]! : 0), 0);

/** Satranç masası: taşa dokun, gidebileceği kareler yanar (ya da sürükle). Son hamle ve şah işaretli. */
export function SatrancBoard({ view, seats, canAct, act, settings, say }: BoardProps<SatrancView, SatrancMove>) {
  const side = chessSideOf(view, view.me);
  const opponent = 1 - view.me;
  const legal = useMemo(() => (canAct ? legalChess(positionOf(view, side)) : []), [canAct, view, side]);
  const [picked, setPicked] = useState<{ view: SatrancView; from: number } | null>(null);
  const from = picked?.view === view ? picked.from : null;
  const [promo, setPromo] = useState<{ view: SatrancView; move: ChessMove } | null>(null);
  const promoting = promo?.view === view ? promo.move : null;
  const mine = legal.filter((m) => m.from === from);
  const targets = new Set(mine.map((m) => m.to));
  const { hint, available, show } = useHint<SatrancMove>("satranc", view, "medium");

  const tap = (at: number) => {
    if (!canAct) return;
    const move = mine.find((m) => m.to === at);
    if (move) {
      if (move.promo !== undefined) return setPromo({ view, move });
      setPicked(null);
      return act({ type: "move", from: move.from, to: move.to });
    }
    if (view.board[at]! * side <= 0) return setPicked(null);
    if (!legal.some((m) => m.from === at)) say(view.check ? t.inCheck : t.stuck);
    setPicked(at === from ? null : { view, from: at });
  };

  const last = view.last;
  const motion = useMemo((): SquareMotion | null => {
    if (!last) return null;
    const paths = [[last.from, last.to]];
    // Rokta kale de kayar.
    const text = view.moves.at(-1) ?? "";
    if (text.startsWith("O-O-O")) paths.push([last.to - 2, last.to + 1]);
    else if (text.startsWith("O-O")) paths.push([last.to + 1, last.to - 1]);
    return { id: `${view.round}-${view.moves.length}`, paths, taken: [] };
  }, [last, view.moves, view.round]);

  const labelOf = (at: number) => {
    const p = view.board[at]!;
    const what = p === 0 ? t.empty : format(p * side > 0 ? t.mine : t.theirs, { piece: t.pieces[Math.abs(p) - 1]! });
    return `${squareName(at)}: ${what}${targets.has(at) ? `, ${strings.tavla.canGo}` : at === from ? `, ${strings.tavla.picked}` : ""}`;
  };
  const plate = (seat: number) => {
    const color = chessSideOf(view, seat);
    const ahead = worth(view.board, color) - worth(view.board, -color);
    const taken = lost(view.board, -color);
    return (
      <Plate view={view} seats={seats} seat={seat} {...(view.rules.games > 1 ? { score: view.scores[seat]! } : {})}>
        <span className={q.line}>
          <span className={q.colorDot} data-color={color === 1 ? "white" : "black"} role="img" aria-label={color === 1 ? strings.dama.white : strings.dama.black} />
          {taken.length > 0 && (
            <span className={q.taken} role="img" aria-label={format(t.taken, { n: taken.length })}>
              {taken.map((p, i) => (
                <ChessPiece key={i} piece={p} />
              ))}
            </span>
          )}
          {ahead > 0 && <span>+{ahead}</span>}
        </span>
      </Plate>
    );
  };

  let status = "";
  if (canAct) status = view.check ? t.checkMe : from === null ? strings.dama.pick : strings.dama.pickTarget;
  else if (view.turn !== null) status = format(view.check ? t.checkThem : strings.tables.playing, { name: seats.names[view.turn]! });

  const moves = view.moves.flatMap((m, i) => (i % 2 === 0 ? [{ n: i / 2 + 1, white: m, black: view.moves[i + 1] }] : []));
  return (
    <>
      <div className={q.top}>{plate(opponent)}</div>
      <SquareBoard
        label={t.board}
        look="satranc"
        cells={view.board}
        flipped={side === -1}
        scale={motionScale(settings)}
        motion={motion}
        marks={{
          last: last ? [last.from, last.to] : [],
          selected: from,
          targets,
          danger: view.check && view.turn !== null ? kingAt(view.board, chessSideOf(view, view.turn)) : view.result?.notes[0]?.code === "mate" ? kingAt(view.board, chessSideOf(view, 1 - view.result.winner!)) : null,
          hint: hint?.type === "move" ? [hint.from, hint.to] : undefined,
        }}
        renderPiece={(p) => <ChessPiece piece={p} />}
        labelOf={labelOf}
        onTap={tap}
        canDrag={(at) => legal.some((m) => m.from === at)}
      >
        {promoting && (
          <div className={q.promo} onClick={() => setPromo(null)}>
            <div className={q.promoBox} role="dialog" aria-label={t.promote} onClick={(e) => e.stopPropagation()}>
              <p>{t.promote}</p>
              <div className={q.promoRow}>
                {[5, 4, 3, 2].map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    autoFocus={kind === 5}
                    aria-label={t.pieces[kind - 1]}
                    onClick={() => {
                      setPromo(null);
                      setPicked(null);
                      act({ type: "move", from: promoting.from, to: promoting.to, promo: kind });
                    }}
                  >
                    <ChessPiece piece={kind * side} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </SquareBoard>
      {moves.length > 0 ? (
        <p className={q.moves} aria-label={t.moves}>
          {moves.slice(-10).map((m) => (
            <span key={m.n}>
              <b>{m.n}.</b> {m.white} {m.black}
            </span>
          ))}
        </p>
      ) : (
        <p className={q.moves} />
      )}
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
