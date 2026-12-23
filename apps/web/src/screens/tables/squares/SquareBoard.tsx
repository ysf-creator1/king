import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import s from "./Squares.module.css";

/** Tahtada oynanan bir hareket: taşlar yollarını kayarak gider, alınanlar sırayla kaybolur. */
export interface SquareMotion {
  /** Her yeni hamlede değişir; aynı hamle iki kez oynatılmaz. */
  readonly id: string;
  readonly paths: readonly (readonly number[])[];
  readonly taken: readonly { readonly at: number; readonly piece: number }[];
}

export interface SquareMarks {
  readonly last?: readonly number[] | undefined;
  readonly selected?: number | null | undefined;
  /** Seçili taşın gidebileceği kareler. */
  readonly targets?: ReadonlySet<number> | undefined;
  /** Oynatılabilir taşlar. */
  readonly movable?: ReadonlySet<number> | undefined;
  /** Şah çekilen kare. */
  readonly danger?: number | null | undefined;
  readonly hint?: readonly number[] | undefined;
}

export interface SquareBoardProps {
  readonly label: string;
  readonly look: "dama" | "satranc";
  readonly cells: readonly number[];
  /** Siyah oynayan tahtayı kendi tarafından görür. */
  readonly flipped: boolean;
  readonly marks: SquareMarks;
  readonly motion: SquareMotion | null;
  /** Hareket süresi katı (game/motion.ts); 0 hareketsiz. */
  readonly scale: number;
  renderPiece(piece: number): ReactNode;
  labelOf(at: number): string;
  onTap(at: number): void;
  /** Sürüklenebilir mi (kendi oynatılabilir taşım). */
  canDrag(at: number): boolean;
  readonly children?: ReactNode;
}

const DRAG_START = 7;
/** Bir karelik hareketin süresi (ms, temel hızda). */
const HOP = 130;

/** 8×8 ahşap tahta: dokun-seç ya da sürükle; son hamle, hedefler ve şah işaretli. */
export function SquareBoard({ label, look, cells, flipped, marks, motion, scale, renderPiece, labelOf, onTap, canDrag, children }: SquareBoardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ at: number; x0: number; y0: number; dx: number; dy: number; moved: boolean } | null>(null);
  const suppress = useRef(false);
  /** İlk çizimdeki hamle oynatılmaz (masaya dönünce eski hamle yeniden kaymasın). */
  const [first] = useState(motion?.id ?? "");
  const [dropped, setDropped] = useState("");
  const fresh = motion !== null && motion.id !== first && scale > 0;
  const played = useRef(first);

  useLayoutEffect(() => {
    const board = ref.current;
    if (!board || motion === null || motion.id === played.current) return;
    played.current = motion.id;
    if (scale === 0) return;
    for (const path of motion.paths) {
      const spot = (at: number) => board.querySelector<HTMLElement>(`[data-cell="${at}"]`)?.getBoundingClientRect();
      const end = spot(path.at(-1)!);
      const piece = board.querySelector<HTMLElement>(`[data-cell="${path.at(-1)}"] [data-piece]`);
      if (!end || !piece || typeof piece.animate !== "function") continue;
      // Sürükleyip bıraktığım taş zaten yerinde: yeniden kaymaz.
      if (dropped === `${path[0]}-${path.at(-1)}`) continue;
      const frames = path.map((at) => {
        const r = spot(at) ?? end;
        return { transform: `translate(${r.left - end.left}px, ${r.top - end.top}px)` };
      });
      const hops = path.length - 1;
      piece.animate(frames, { duration: (hops === 1 ? HOP * 1.4 : HOP * hops * 1.25) * scale, easing: hops === 1 ? "cubic-bezier(.25,.8,.3,1)" : "linear" });
    }
  });

  const down = (at: number) => (e: PointerEvent<HTMLButtonElement>) => {
    suppress.current = false;
    if (e.button !== 0 || !canDrag(at)) return;
    setDrag({ at, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, moved: false });
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    if (drag === null) return;
    const [dx, dy] = [e.clientX - drag.x0, e.clientY - drag.y0];
    const moved = drag.moved || Math.hypot(dx, dy) > DRAG_START;
    if (moved && !drag.moved && marks.selected !== drag.at) onTap(drag.at);
    setDrag({ ...drag, dx, dy, moved });
  };
  const up = (e: PointerEvent<HTMLButtonElement>) => {
    if (drag === null) return;
    setDrag(null);
    if (!drag.moved) return;
    suppress.current = true;
    const to = document.elementFromPoint?.(e.clientX, e.clientY)?.closest<HTMLElement>("[data-cell]")?.dataset.cell;
    if (to === undefined || Number(to) === drag.at) return;
    if (marks.targets?.has(Number(to))) setDropped(`${drag.at}-${to}`);
    onTap(Number(to));
  };

  const order = Array.from({ length: 64 }, (_, i) => (flipped ? 63 - i : i));
  return (
    <div className={s.fit}>
      <div className={[s.frame, s[look]].join(" ")}>
        <span className={s.files} aria-hidden="true">
          {[..."abcdefgh"].map((_, i, all) => (
            <span key={i} data-t={flipped ? all[7 - i] : all[i]} />
          ))}
        </span>
        <span className={s.ranks} aria-hidden="true">
          {Array.from({ length: 8 }, (_, i) => (
            <span key={i} data-t={flipped ? i + 1 : 8 - i} />
          ))}
        </span>
        <div ref={ref} className={s.grid} role="group" aria-label={label} data-fan>
          {order.map((at) => {
            const piece = cells[at]!;
            const dragging = drag?.moved && drag.at === at;
            const gone = fresh ? motion.taken.findIndex((x) => x.at === at) : -1;
            return (
              <button
                key={at}
                type="button"
                data-cell={at}
                className={[
                  s.cell,
                  ((at >> 3) + at) % 2 === 1 ? s.dark : "",
                  marks.last?.includes(at) ? s.last : "",
                  marks.hint?.includes(at) ? s.hint : "",
                  marks.selected === at ? s.selected : "",
                  marks.danger === at ? s.danger : "",
                  marks.targets?.has(at) ? (piece === 0 ? s.target : s.capture) : "",
                  marks.movable?.has(at) ? s.movable : "",
                  dragging ? s.lifted : "",
                ].join(" ")}
                aria-label={labelOf(at)}
                aria-pressed={marks.selected === at}
                onClick={() => (suppress.current ? (suppress.current = false) : onTap(at))}
                onPointerDown={down(at)}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={() => setDrag(null)}
              >
                {gone >= 0 && (
                  <span key={motion!.id} className={s.ghost} style={{ animationDelay: `${(gone + 0.6) * HOP * scale}ms` }} aria-hidden="true">
                    {renderPiece(motion!.taken[gone]!.piece)}
                  </span>
                )}
                {piece !== 0 && (
                  <span className={s.piece} data-piece={piece} style={dragging ? { transform: `translate(${drag.dx}px, ${drag.dy - 14}px) scale(1.18)` } : undefined}>
                    {renderPiece(piece)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {children}
      </div>
    </div>
  );
}
