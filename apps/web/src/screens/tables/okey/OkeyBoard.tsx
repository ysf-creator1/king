import { absolute, arrangeRack, finishingTiles, kindOf, leftTile, moveOnRack, rearrangeRack, type OkeyMove, type OkeyView } from "@king/games";
import { useMemo, useState } from "react";
import { format, strings } from "../../../i18n";
import { MeChip, Plate } from "../Plate";
import { Rack } from "../Rack";
import s from "../Tables.module.css";
import { DiscardStack, Indicator, TileBack, TileFace } from "../Tile";
import { useFlightHints } from "../../../components/flight/Flights";
import { tileFlights } from "../tileFlights";
import ti from "../Tiles.module.css";
import { tileName } from "../tiles";
import type { BoardProps } from "../types";
import { useRack, useRackShape } from "../useRack";
import { DiscardHistory, PeekButton } from "../DiscardHistory";
import { ReactionSlot } from "../../reactions/ReactionSlot";

const t = strings.okey;

/** Bir oyuncunun atma köşesi: üstteki taş. */
function Corner({
  view,
  seat,
  name,
  className,
  owner = false,
  onPeek,
}: {
  view: OkeyView;
  seat: number;
  name: string;
  className: string | undefined;
  owner?: boolean;
  onPeek(): void;
}) {
  return (
    <div className={[ti.corner, className].join(" ")} role="group" aria-label={format(strings.tiles.discardOf, { name })}>
      <PeekButton tiles={view.discards[seat]!} okey={view.okey} name={name} onPeek={onPeek}>
        <DiscardStack tiles={view.discards[seat]!} okey={view.okey} zone={`corner-${seat}`} />
      </PeekButton>
      {/* Köşenin sahibi görünür: kimin attığı anlaşılsın. */}
      {owner && (
        <span className={ti.caption} aria-hidden="true" data-solid>
          {name}
        </span>
      )}
    </div>
  );
}

/** Okey masası: ortada deste ve gösterge, köşelerde atılan taşlar, altta ıstaka. */
export function OkeyBoard({ view, seats, canAct, act, say, settings }: BoardProps<OkeyView, OkeyMove>) {
  // Dikeyde 2×10, yatayda gerçek ıstaka gibi 2×15.
  const [ROWS, COLS] = useRackShape([2, 10], [3, 8]);
  const [slots, setSlots] = useRack(`okey-${view.round}`, view.hand, () => arrangeRack(view.hand, view.okey, "melds", ROWS, COLS), ROWS, COLS);
  const [picked, setPicked] = useState<number | null>(null);
  const [peek, setPeek] = useState(false);
  const selected = picked !== null && view.hand.includes(picked) ? picked : null;
  const finishing = useMemo(() => (canAct ? finishingTiles(view) : []), [canAct, view]);

  const drawing = canAct && view.step === "draw";
  const discarding = canAct && view.step === "discard";
  const left = leftTile(view);
  const [right, top, leftSeat] = [absolute(view, 1), absolute(view, 2), absolute(view, 3)];
  useFlightHints(tileFlights(view));

  /** Elim bitiyor: "At" ile "Bitir" yan yana, karar oyuncuda (okeye dönmek isteyen atar). */
  const closing = finishing.length > 0;

  const discard = (tile: number) => {
    if (!discarding) return say(drawing ? t.drawFirst : t.notYourTurn);
    setPicked(null);
    act({ type: "discard", tile });
  };
  const finish = (tile: number | null) => {
    if (!discarding) return say(drawing ? t.drawFirst : t.notYourTurn);
    // Aynı türden eşi de olur: seçilen taş bitirmiyorsa bitiren taş kullanılır.
    const pick = tile === null ? finishing[0] : finishing.find((x) => kindOf(x) === kindOf(tile));
    if (pick === undefined) return say(t.cannotFinish);
    act({ type: "finish", tile: pick });
  };
  const arrange = (mode: "melds" | "pairs") => setSlots(rearrangeRack(slots, view.hand, view.okey, mode, ROWS, COLS));

  let status: string;
  if (drawing) status = t.draw;
  else if (closing) status = t.finishHint;
  else if (discarding) status = selected === null ? t.pickTile : t.discardHint;
  else if (view.phase === "play" && view.turn !== null) status = format(strings.tables.playing, { name: seats.names[view.turn]! });
  else status = "";

  return (
    <>
      <div className={ti.table}>
        <Corner view={view} seat={top} name={seats.names[top]!} className={ti.topLeft} owner onPeek={() => setPeek(true)} />
        <div className={ti.top}>
          <Plate view={view} seats={seats} seat={top} score={view.scores[top]} />
        </div>
        <Corner view={view} seat={right} name={seats.names[right]!} className={ti.topRight} owner onPeek={() => setPeek(true)} />

        <div className={ti.left}>
          <Plate view={view} seats={seats} seat={leftSeat} score={view.scores[leftSeat]} />
        </div>
        <div className={ti.center} data-drop="finish" data-solid>
          <button
            type="button"
            data-anchor="deck"
            className={[ti.pile, drawing ? ti.callout : ""].join(" ")}
            disabled={!drawing}
            aria-label={format(t.pile, { n: view.pileCount })}
            onClick={() => act({ type: "draw", from: "pile" })}
          >
            <TileBack />
            <span className={ti.caption}>{format(t.pileCount, { n: view.pileCount })}</span>
          </button>
          <Indicator view={view} />
        </div>
        <div className={ti.right}>
          <Plate view={view} seats={seats} seat={right} score={view.scores[right]} />
        </div>

        <div className={[ti.corner, ti.bottomLeft].join(" ")}>
          <button
            type="button"
            className={[ti.take, drawing && left !== null ? ti.callout : ""].join(" ")}
            disabled={!drawing || left === null}
            aria-label={
              left === null
                ? format(strings.tiles.discardOf, {
                    name: seats.names[leftSeat]!,
                  })
                : format(t.take, { tile: tileName(left, view.okey) })
            }
            onClick={() => act({ type: "draw", from: "left" })}
          >
            <DiscardStack tiles={view.discards[leftSeat]!} okey={view.okey} label={false} depth={false} zone={`corner-${leftSeat}`} />{" "}
            <span className={ti.caption}>{drawing && left !== null ? t.takeShort : " "}</span>
          </button>
        </div>
        <div className={[ti.corner, ti.bottomRight].join(" ")} data-drop="discard" data-solid>
          <Corner view={view} seat={view.me} name={seats.names[view.me]!} className={undefined} onPeek={() => setPeek(true)} />
          <span className={ti.caption}>{discarding ? t.dropHere : " "}</span>
        </div>
      </div>

      <div className={s.status}>
        <MeChip view={view} seats={seats} label={t.myScoreLabel}>
          {format(t.myScore, { n: view.scores[view.me]! })}
        </MeChip>
        <ReactionSlot />
        <p className={[s.statusText, canAct ? s.statusMine : ""].join(" ")} role="status">
          {status}
        </p>
        {canAct && view.canShow && !closing && (
          <button type="button" className={s.special} aria-label={t.showLabel} onClick={() => act({ type: "show" })}>
            {t.show}
          </button>
        )}
      </div>

      <Rack
        turn={view.turn === view.me}
        slots={slots}
        cols={COLS}
        okey={view.okey}
        selected={selected === null ? [] : [selected]}
        fresh={view.drawn}
        onSelect={(tile) => {
          // Tek dokunuşta sıra bendeyse taş atılır; dokun-seçte seçili taşa ikinci dokunuş atar; sürüklemede yalnız seçer.
          // El bitiyorken dokunuş yalnız seçer: yanlışlıkla ne atılır ne bitirilir, düğmeler karar verir.
          if (discarding && !closing && (settings.playStyle === "oneTap" || (settings.playStyle === "tap" && tile === selected))) discard(tile);
          else setPicked(tile === selected ? null : tile);
        }}
        onMove={(from, to) => {
          setPicked(null);
          setSlots(moveOnRack(slots, from, to, COLS));
        }}
        onDrop={(tile, target) => (target === "finish" ? finish(tile) : discard(tile))}
      />

      <div className={s.actions}>
        <button type="button" className={s.small} onClick={() => arrange("melds")}>
          {t.arrangeMelds}
        </button>
        <button type="button" className={s.small} onClick={() => arrange("pairs")}>
          {t.arrangePairs}
        </button>
        {drawing ? (
          <button type="button" className={s.main} onClick={() => act({ type: "draw", from: "pile" })}>
            {t.drawButton}
          </button>
        ) : (
          <div className={s.pair}>
            <button
              type="button"
              className={[s.main, discarding ? "" : s.idle].join(" ")}
              // Atma sırası bende ama taş seçilmedi (ilk el gibi): düğme yine renkli, dokununca ne yapılacağını söyler.
              disabled={!discarding}
              onClick={() => (selected === null ? say(t.pickTile) : discard(selected))}
            >
              {t.discard}
            </button>
            {closing && (
              <button type="button" className={[s.main, s.finish].join(" ")} onClick={() => finish(selected !== null && finishing.some((x) => kindOf(x) === kindOf(selected)) ? selected : null)}>
                {t.finish}
              </button>
            )}
          </div>
        )}
      </div>
      {peek && <DiscardHistory discards={view.discards} okey={view.okey} names={seats.names} me={view.me} onClose={() => setPeek(false)} />}
    </>
  );
}

/** El özetinde bitenin perleri (ya da çiftleri) ve attığı son taş. */
export function OkeyRevealView({ view, names }: { view: OkeyView; names: readonly string[] }) {
  if (view.reveal === null) return null;
  const { seat, groups, discard } = view.reveal;
  return (
    <div className={ti.reveal} role="group" aria-label={format(t.handOf, { name: names[seat]! })}>
      {groups.map((group, i) => (
        <span key={i} className={ti.group}>
          {group.map((tile) => (
            <TileFace key={tile} tile={tile} okey={view.okey} />
          ))}
        </span>
      ))}
      <span className={[ti.group, ti.lastTile].join(" ")}>
        <TileFace tile={discard} okey={view.okey} />
      </span>
    </div>
  );
}
