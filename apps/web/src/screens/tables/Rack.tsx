import type { Slots } from "@king/games";
import { kindOf } from "@king/games";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { format, strings } from "../../i18n";
import { TileBack, TileFace } from "./Tile";
import tb from "./Tables.module.css";
import s from "./Tiles.module.css";
import { tileName } from "./tiles";

const t = strings.tiles;
/** Bu kadar hareket dokunuş değil sürükleme sayılır. */
const DRAG_START = 8;
/** Ters duran okeye dokununca yüzü bu kadar görünür (ms). */
const PEEK_MS = 2000;

interface Drag {
  readonly tile: number;
  readonly from: number;
  readonly x0: number;
  readonly y0: number;
  readonly dx: number;
  readonly dy: number;
  readonly moved: boolean;
  /** Masaya bırakılırsa birlikte gidecek taşlar (`together`). */
  readonly mates: readonly number[];
}

export interface RackMark {
  readonly tiles: readonly number[];
  readonly label?: string;
}

/** Parmağın altındaki hedef: ıstakada yuva (`slot`) ya da masada `data-drop` alanı. */
function targetAt(x: number, y: number): { slot: number } | { drop: string } | null {
  const el = document.elementFromPoint?.(x, y);
  const slot = el?.closest<HTMLElement>("[data-slot]");
  if (slot) return { slot: Number(slot.dataset.slot) };
  const drop = el?.closest<HTMLElement>("[data-drop]");
  return drop ? { drop: drop.dataset.drop! } : null;
}

/**
 * Istaka: taşa dokununca seçilir, başka yuvaya dokununca oraya gider; taş sürüklenerek de dizilir
 * ya da masadaki bir yere (atma köşesi, orta) bırakılır. Ok tuşları seçili taşı kaydırır.
 */
export function Rack({
  slots,
  cols,
  okey,
  selected,
  fresh = null,
  turn = false,
  marks = [],
  onSelect,
  onMove,
  onDrop,
  together,
}: {
  slots: Slots;
  cols: number;
  okey: number;
  selected: readonly number[];
  /** Yeni çekilen taş (işaretlenir). */
  fresh?: number | null;
  /** Sıra bende: çerçeve sıra renginde, üstünde üçgen. */
  turn?: boolean;
  /** Tanınan perler: altlarında birleşik ışıklı çizgi, ortasında `label` (puanı). Taşları yan yana durmalı. */
  marks?: readonly RackMark[];
  onSelect(tile: number): void;
  onMove(from: number, to: number): void;
  onDrop(tile: number, target: string): void;
  /** Taş masadaki bu yere bırakılırsa onunla giden taşlar: sürüklerken onlar da birlikte kalkar. */
  together?(tile: number, target: string): readonly number[];
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const suppressClick = useRef(false);
  // Okey taşı ıstakada ters durur (gerçek oyundaki gibi saklı); dokununca 2 sn yüzü görünür.
  const [peek, setPeek] = useState<number | null>(null);
  useEffect(() => {
    if (peek === null) return;
    const id = setTimeout(() => setPeek(null), PEEK_MS);
    return () => clearTimeout(id);
  }, [peek]);

  const down = (tile: number, from: number) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    suppressClick.current = false;
    setDrag({
      tile,
      from,
      x0: e.clientX,
      y0: e.clientY,
      dx: 0,
      dy: 0,
      moved: false,
      mates: [],
    });
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    if (drag === null) return;
    const [dx, dy] = [e.clientX - drag.x0, e.clientY - drag.y0];
    const moved = drag.moved || Math.hypot(dx, dy) > DRAG_START;
    const over = together && moved ? targetAt(e.clientX, e.clientY) : null;
    setDrag({ ...drag, dx, dy, moved, mates: together && over && "drop" in over ? together(drag.tile, over.drop) : [] });
  };
  const up = (e: PointerEvent<HTMLButtonElement>) => {
    if (drag === null) return;
    setDrag(null);
    if (!drag.moved) return;
    suppressClick.current = true;
    const target = targetAt(e.clientX, e.clientY);
    if (target === null) return;
    if ("slot" in target) onMove(drag.from, target.slot);
    else onDrop(drag.tile, target.drop);
  };
  const key = (from: number) => (e: KeyboardEvent) => {
    const step = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -cols,
      ArrowDown: cols,
    }[e.key];
    if (step === undefined || from + step < 0 || from + step >= slots.length) return;
    e.preventDefault();
    onMove(from, from + step);
  };
  const onEmpty = (e: MouseEvent<HTMLElement>) => {
    const slot = (e.target as HTMLElement).closest<HTMLElement>("[data-slot]");
    const chosen = selected.length === 1 ? slots.indexOf(selected[0]!) : -1;
    if (slot && chosen >= 0 && slots[Number(slot.dataset.slot)] === null) onMove(chosen, Number(slot.dataset.slot));
  };

  /** Yuva → perdeki yeri. Per taşları kendi içinde sıralanmış gelebilir; yer ıstakadan okunur. */
  const parts = new Map<number, { readonly first: boolean; readonly last: boolean; readonly label: string | undefined }>();
  for (const mark of marks) {
    const at = mark.tiles.map((tile) => slots.indexOf(tile)).sort((a, b) => a - b);
    at.forEach((slot, i) => parts.set(slot, { first: i === 0, last: i === at.length - 1, label: i === 0 ? mark.label : undefined }));
  }

  return (
    <div
      className={[s.rack, turn ? tb.handTurn : ""].join(" ")}
      data-my-hand
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      role="group"
      aria-label={t.rack}
      data-fan
      data-zone="rack"
      data-anchor="hand"
      onClick={onEmpty}
    >
      {slots.map((tile, i) => {
        const chosen = tile !== null && selected.includes(tile);
        const dragging = drag !== null && drag.moved && tile !== null && (drag.tile === tile || drag.mates.includes(tile));
        const part = parts.get(i);
        const size = part?.label === undefined ? 0 : marks.find((m) => m.tiles.includes(tile!))!.tiles.length;
        return (
          <div
            key={i}
            className={[s.slot, part ? s.marked : "", part?.first ? s.markFirst : "", part?.last ? s.markLast : ""].filter(Boolean).join(" ")}
            data-slot={i}
          >
            {tile !== null && (
              <button
                key={tile}
                type="button"
                className={[s.tileButton, peek === tile ? s.peeking : "", chosen ? s.chosen : "", tile === fresh ? s.fresh : "", dragging ? s.dragging : ""].join(" ")}
                style={
                  dragging
                    ? {
                        transform: `translate(${drag.dx}px, ${drag.dy}px) scale(1.15)`,
                      }
                    : undefined
                }
                aria-pressed={chosen}
                aria-label={tile === fresh ? format(t.fresh, { tile: tileName(tile, okey) }) : tileName(tile, okey)}
                data-tile={tile}
                onPointerDown={down(tile, i)}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={key(i)}
                onClick={() => {
                  if (suppressClick.current) {
                    suppressClick.current = false;
                    return;
                  }
                  // Ters duran okeye ilk dokunuş yalnız yüzünü gösterir (yanlışlıkla atılmasın); açıkken dokunuş seçer/atar.
                  if (kindOf(tile) === okey && peek !== tile) return setPeek(tile);
                  onSelect(tile);
                }}
              >
                {kindOf(tile) === okey && peek !== tile ? (
                  <TileBack key="back" fly={tile} className={s.turned} />
                ) : (
                  <TileFace key="face" tile={tile} okey={okey} label={false} fly />
                )}
              </button>
            )}
            {part?.label !== undefined && (
              <span className={s.markLabel} style={{ "--n": size } as CSSProperties} aria-hidden="true">
                {part.label}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
