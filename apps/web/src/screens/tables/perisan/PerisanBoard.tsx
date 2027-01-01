import {
  absolute,
  arrangeRack,
  rearrangeRack,
  kindOf,
  leftTile,
  moveOnRack,
  partnerOf,
  penaltyOf,
  perisanFinishingTiles,
  showBonusFor,
  type PerisanMove,
  type PerisanView,
} from "@king/games";
import { useMemo, useState } from "react";
import { useFlightHints } from "../../../components/flight/Flights";
import { format, strings } from "../../../i18n";
import { MeChip, Plate } from "../Plate";
import { Rack } from "../Rack";
import s from "../Tables.module.css";
import { DiscardStack, Indicator, TileBack, TileFace } from "../Tile";
import { tileFlights } from "../tileFlights";
import ti from "../Tiles.module.css";
import { tileName } from "../tiles";
import type { BoardProps } from "../types";
import { useRack, useRackShape } from "../useRack";
import { DiscardHistory, PeekButton } from "../DiscardHistory";
import p from "./Perisan.module.css";
import { ReactionSlot } from "../../reactions/ReactionSlot";

/** Okey ile ortak yazılar (taş çek, at, Seri diz...). */
const o = strings.okey;
const t = strings.perisan;

const isPartners = (view: PerisanView) => view.rules.mode === "partners";

/** Plakada ve özette puan: eşlide yanında takım toplamı. */
export function perisanScore(view: PerisanView, seat: number): string {
  const n = view.scores[seat]!;
  return isPartners(view)
    ? format(t.teamScore, { n, team: n + view.scores[partnerOf(seat)]! })
    : String(n);
}

/** Bir oyuncunun atma köşesi: üstteki taş. */
function Corner({
  view,
  seat,
  name,
  className,
  owner = false,
  onPeek,
}: {
  view: PerisanView;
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

/** Perişan masası: Okey masası gibi; gösterge el boyunca gösterilebilir, puan ceza usulü. */
export function PerisanBoard({
  view,
  seats,
  canAct,
  act,
  say,
  settings,
}: BoardProps<PerisanView, PerisanMove>) {
  const [ROWS, COLS] = useRackShape([2, 10], [3, 8]);
  const [slots, setSlots] = useRack(
    `perisan-${view.round}`,
    view.hand,
    () => arrangeRack(view.hand, view.okey, "melds", ROWS, COLS),
    ROWS,
    COLS,
  );
  const [picked, setPicked] = useState<number | null>(null);
  const [peek, setPeek] = useState(false);
  const selected =
    picked !== null && view.hand.includes(picked) ? picked : null;
  // Elde kalırsa yazılacak ceza: en iyi dizilişe göre (taş çekince, atınca güncellenir).
  const livePenalty = useMemo(
    () =>
      view.phase === "play" && view.hand.length > 0
        ? penaltyOf(view.hand, view.okey)
        : null,
    [view.phase, view.hand, view.okey],
  );
  const finishing = useMemo(
    () => (canAct ? perisanFinishingTiles(view) : []),
    [canAct, view],
  );

  const drawing = canAct && view.step === "draw";
  const discarding = canAct && view.step === "discard";
  const left = leftTile(view);
  const [right, top, leftSeat] = [
    absolute(view, 1),
    absolute(view, 2),
    absolute(view, 3),
  ];
  const plate = (seat: number) => (
    <Plate view={view} seats={seats} seat={seat} score={view.scores[seat]}>
      {isPartners(view) && seat === partnerOf(view.me) && (
        <span className={s.plateNote}>{t.partner}</span>
      )}
    </Plate>
  );
  useFlightHints(tileFlights(view));

  /** Elim bitiyor: "At" ile "Bitir" yan yana, karar oyuncuda (okeye dönmek isteyen atar). */
  const closing = finishing.length > 0;

  const discard = (tile: number) => {
    if (!discarding) return say(drawing ? o.drawFirst : o.notYourTurn);
    setPicked(null);
    act({ type: "discard", tile });
  };
  const finish = (tile: number | null) => {
    if (!discarding) return say(drawing ? o.drawFirst : o.notYourTurn);
    // Aynı türden eşi de olur: seçilen taş bitirmiyorsa bitiren taş kullanılır.
    const pick =
      tile === null
        ? finishing[0]
        : finishing.find((x) => kindOf(x) === kindOf(tile));
    if (pick === undefined) return say(o.cannotFinish);
    act({ type: "finish", tile: pick });
  };
  const arrange = (mode: "melds" | "pairs") =>
    setSlots(rearrangeRack(slots, view.hand, view.okey, mode, ROWS, COLS));

  let status: string;
  if (drawing) status = o.draw;
  else if (closing) status = o.finishHint;
  else if (discarding) status = selected === null ? o.pickTile : o.discardHint;
  else if (view.phase === "play" && view.turn !== null)
    status = format(strings.tables.playing, { name: seats.names[view.turn]! });
  else status = "";

  const showButton = canAct && view.canShow && (
    <button
      type="button"
      className={s.special}
      aria-label={format(t.showLabel, { n: showBonusFor(view.okey) })}
      onClick={() => act({ type: "show" })}
    >
      {o.show}
    </button>
  );

  return (
    <>
      {view.hands !== null ? (
        <OpenHands
          view={view}
          names={seats.names}
          order={[top, leftSeat, right]}
        />
      ) : (
        <div className={ti.table}>
          <Corner
            view={view}
            seat={top}
            name={seats.names[top]!}
            className={ti.topLeft}
            owner
            onPeek={() => setPeek(true)}
          />
          <div className={ti.top}>{plate(top)}</div>
          <Corner
            view={view}
            seat={right}
            name={seats.names[right]!}
            className={ti.topRight}
            owner
            onPeek={() => setPeek(true)}
          />

          <div className={ti.left}>{plate(leftSeat)}</div>
          <div className={ti.center} data-drop="finish" data-solid>
            <button
              type="button"
              data-anchor="deck"
              className={[ti.pile, drawing ? ti.callout : ""].join(" ")}
              disabled={!drawing}
              aria-label={format(o.pile, { n: view.pileCount })}
              onClick={() => act({ type: "draw", from: "pile" })}
            >
              <TileBack />
              <span className={ti.caption}>
                {format(o.pileCount, { n: view.pileCount })}
              </span>
            </button>
            <Indicator view={view} />
          </div>
          <div className={ti.right}>{plate(right)}</div>

          <div className={[ti.corner, ti.bottomLeft].join(" ")}>
            <button
              type="button"
              className={[
                ti.take,
                drawing && left !== null ? ti.callout : "",
              ].join(" ")}
              disabled={!drawing || left === null}
              aria-label={
                left === null
                  ? format(strings.tiles.discardOf, {
                      name: seats.names[leftSeat]!,
                    })
                  : format(o.take, { tile: tileName(left, view.okey) })
              }
              onClick={() => act({ type: "draw", from: "left" })}
            >
              <DiscardStack
                tiles={view.discards[leftSeat]!}
                okey={view.okey}
                label={false}
                depth={false}
                zone={`corner-${leftSeat}`}
              />{" "}
              <span className={ti.caption}>
                {drawing && left !== null ? o.takeShort : " "}
              </span>
            </button>
          </div>
          <div
            className={[ti.corner, ti.bottomRight].join(" ")}
            data-drop="discard"
            data-solid
          >
            <Corner
              view={view}
              seat={view.me}
              name={seats.names[view.me]!}
              className={undefined}
              onPeek={() => setPeek(true)}
            />
            <span className={ti.caption}>{discarding ? o.dropHere : " "}</span>
          </div>
        </div>
      )}

      <div className={s.status}>
        <MeChip view={view} seats={seats} label={o.myScoreLabel}>
          {isPartners(view)
            ? perisanScore(view, view.me)
            : format(t.myScore, { n: view.scores[view.me]! })}
          {livePenalty !== null && (
            <span className={s.liveCount}>
              {format(livePenalty.pairs ? t.livePenaltyPairs : t.livePenalty, { n: livePenalty.sum })}
            </span>
          )}
        </MeChip>
        <ReactionSlot />
        <p
          className={[s.statusText, canAct ? s.statusMine : ""].join(" ")}
          role="status"
        >
          {status}
        </p>
        {showButton}
      </div>

      <Rack
        turn={view.turn === view.me}
        slots={slots}
        cols={COLS}
        okey={view.okey}
        selected={selected === null ? [] : [selected]}
        fresh={view.drawn}
        onSelect={(tile) => {
          // El bitiyorken dokunuş yalnız seçer: yanlışlıkla ne atılır ne bitirilir, düğmeler karar verir.
          if (
            discarding &&
            !closing &&
            (settings.playStyle === "oneTap" ||
              (settings.playStyle === "tap" && tile === selected))
          )
            discard(tile);
          else setPicked(tile === selected ? null : tile);
        }}
        onMove={(from, to) => {
          setPicked(null);
          setSlots(moveOnRack(slots, from, to, COLS));
        }}
        onDrop={(tile, target) =>
          target === "finish" ? finish(tile) : discard(tile)
        }
      />

      <div className={s.actions}>
        <button
          type="button"
          className={s.small}
          onClick={() => arrange("melds")}
        >
          {o.arrangeMelds}
        </button>
        <button
          type="button"
          className={s.small}
          onClick={() => arrange("pairs")}
        >
          {o.arrangePairs}
        </button>
        {drawing ? (
          <button
            type="button"
            className={s.main}
            onClick={() => act({ type: "draw", from: "pile" })}
          >
            {o.drawButton}
          </button>
        ) : (
          <div className={s.pair}>
            <button
              type="button"
              className={[s.main, discarding ? "" : s.idle].join(" ")}
              disabled={!discarding}
              onClick={() =>
                selected === null ? say(o.pickTile) : discard(selected)
              }
            >
              {o.discard}
            </button>
            {closing && (
              <button
                type="button"
                className={[s.main, s.finish].join(" ")}
                onClick={() => finish(selected !== null && finishing.some((x) => kindOf(x) === kindOf(selected)) ? selected : null)}
              >
                {o.finish}
              </button>
            )}
          </div>
        )}
      </div>
      {peek && (
        <DiscardHistory
          discards={view.discards}
          okey={view.okey}
          names={seats.names}
          me={view.me}
          onClose={() => setPeek(false)}
        />
      )}
    </>
  );
}

/** Taşları renge ve sayıya göre dizer; okeyler sona. */
const byKind = (tiles: readonly number[], okey: number) =>
  [...tiles].sort(
    (a, b) =>
      (kindOf(a) === okey ? 99 : kindOf(a)) -
        (kindOf(b) === okey ? 99 : kindOf(b)) || a - b,
  );

/**
 * El bitince masada herkesin taşları açılır (özet birkaç saniye sonra gelir). Bitenin perleri
 * dizili, diğerlerinde perdeki taşlar önce, cezalı taşlar ayrı ve işaretli.
 */
function OpenHands({
  view,
  names,
  order,
}: {
  view: PerisanView;
  names: readonly string[];
  order: readonly number[];
}) {
  return (
    <section className={p.hands} aria-label={t.handsLabel}>
      <h2 className={p.handsTitle}>
        {view.result?.winner === null ? t.patTitle : t.handsLabel}
      </h2>
      {order.map((seat) => {
        const hand = view.hands![seat]!;
        const finisher = view.reveal?.seat === seat ? view.reveal : null;
        const penalty = view.penalties?.[seat] ?? null;
        const loose = penalty?.tiles ?? [];
        const kept = hand.filter((tile) => !loose.includes(tile));
        return (
          <div key={seat} className={p.handRow}>
            <span className={p.penaltyName}>
              {format(t.handOf, { name: names[seat]! })}
            </span>
            <div
              className={p.handTiles}
              role="group"
              aria-label={format(t.handOf, { name: names[seat]! })}
            >
              {finisher ? (
                finisher.groups.map((group, i) => (
                  <span key={i} className={ti.group}>
                    {group.map((tile) => (
                      <TileFace key={tile} tile={tile} okey={view.okey} />
                    ))}
                  </span>
                ))
              ) : (
                <>
                  <span className={ti.group}>
                    {byKind(kept, view.okey).map((tile) => (
                      <TileFace key={tile} tile={tile} okey={view.okey} />
                    ))}
                  </span>
                  {loose.length > 0 && (
                    <span
                      className={[ti.group, p.loose].join(" ")}
                      aria-label={format(t.penaltyOf, {
                        name: names[seat]!,
                        sum: penalty!.sum,
                      })}
                    >
                      {byKind(loose, view.okey).map((tile) => (
                        <TileFace key={tile} tile={tile} okey={view.okey} />
                      ))}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}

/** El özeti: bitenin perleri ve son taşı, sonra herkesin cezalı taşları. */
export function PerisanReveal({
  view,
  names,
}: {
  view: PerisanView;
  names: readonly string[];
}) {
  return (
    <div className={p.reveal}>
      {view.reveal && (
        <span className={p.penaltyName}>
          {format(t.finishedOf, { name: names[view.reveal.seat]! })}
        </span>
      )}
      {view.reveal && (
        <div
          className={ti.reveal}
          role="group"
          aria-label={format(t.finishedOf, { name: names[view.reveal.seat]! })}
        >
          {view.reveal.groups.map((group, i) => (
            <span key={i} className={ti.group}>
              {group.map((tile) => (
                <TileFace key={tile} tile={tile} okey={view.okey} />
              ))}
            </span>
          ))}
          <span className={[ti.group, ti.lastTile].join(" ")}>
            <TileFace tile={view.reveal.discard} okey={view.okey} />
          </span>
        </div>
      )}
      {view.penalties?.map((penalty, seat) =>
        penalty === null ? null : (
          <div key={seat} className={p.penaltyRow}>
            <span className={p.penaltyName}>
              {format(
                penalty.ready
                  ? t.readyOf
                  : penalty.sum > 0
                    ? penalty.pairs
                      ? t.penaltyPairsOf
                      : t.penaltyOf
                    : t.noPenalty,
                { name: names[seat]!, sum: penalty.sum },
              )}
            </span>
            {penalty.tiles.length > 0 && (
              <span
                className={ti.group}
                role="group"
                aria-label={format(t.penaltyOf, {
                  name: names[seat]!,
                  sum: penalty.sum,
                })}
              >
                {penalty.tiles.map((tile) => (
                  <TileFace key={tile} tile={tile} okey={view.okey} />
                ))}
              </span>
            )}
          </div>
        ),
      )}
    </div>
  );
}
