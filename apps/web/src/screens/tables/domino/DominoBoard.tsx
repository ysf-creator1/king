import { dominoAllies, dominoEnds, dominoPlays, dominoTeams, isDouble, pipSum, relative, type DominoEnd, type DominoMove, type DominoView } from "@king/games";
import { useMemo, useState, type KeyboardEvent } from "react";
import { useLandscape } from "../../../game/useLandscape";
import { format, strings } from "../../../i18n";
import { ReactionSlot } from "../../reactions/ReactionSlot";
import { MeChip, Plate } from "../Plate";
import s from "../Tables.module.css";
import type { BoardProps } from "../types";
import { useHint } from "../useHint";
import d from "./Domino.module.css";
import { DominoFace, DominoShape } from "./DominoTile";
import { layoutChain, type Spot } from "./layout";

const t = strings.domino;
const nameOf = (tile: number) => {
  const [a, b] = dominoEnds(tile);
  return a === b ? format(t.doubleName, { n: a }) : `${b}-${a}`;
};
const place = ({ x, y, turn }: Spot) => ({ transform: `translate(${x * 40}px, ${y * 40}px) rotate(${turn}deg)` });

/** Domino masası: ortada kıvrılan zincir, altta taşlarım. Uyan taş seçilince konabileceği uçlar yanar. */
export function DominoBoard({ view, seats, canAct, act, settings, say }: BoardProps<DominoView, DominoMove>) {
  const landscape = useLandscape();
  const plays = useMemo(() => (canAct ? dominoPlays(view.hand, view.chain, view.opener) : []), [canAct, view]);
  const [picked, setPicked] = useState<number | null>(null);
  /** Son taşım ve uyuyor: kendiliğinden seçilidir, koyunca el biter. */
  const closing = view.hand.length === 1 && plays.length > 0;
  const selected = picked !== null && plays.some((p) => p.tile === picked) ? picked : closing ? view.hand[0]! : null;
  const ends = plays.filter((p) => p.tile === selected).map((p) => p.end);
  const { hint, available, show } = useHint<DominoMove>("domino", view, "hard");
  const layout = useMemo(() => (view.chain.length > 0 ? layoutChain(view.chain, view.start, landscape ? 1.9 : 1) : null), [view.chain, view.start, landscape]);

  const play = (tile: number, end: DominoEnd) => {
    setPicked(null);
    act({ type: "play", tile, end });
  };
  const tap = (tile: number) => {
    if (!canAct) return;
    const mine = plays.filter((p) => p.tile === tile);
    if (mine.length === 0) return say(view.opener !== null ? format(t.mustOpen, { tile: nameOf(view.opener) }) : plays.length === 0 ? (view.rules.draw && view.stock > 0 ? t.mustDraw : t.mustPass) : t.doesNotFit);
    // Tek uca uyuyorsa ikinci dokunuş (ya da "tek dokunuş" ayarında ilki) koyar.
    if (mine.length === 1 && (settings.playStyle === "oneTap" || tile === selected)) return play(tile, mine[0]!.end);
    setPicked(tile === selected ? null : tile);
  };

  const canDraw = canAct && plays.length === 0 && view.rules.draw && view.stock > 0;
  const mustPass = canAct && plays.length === 0 && !canDraw;
  const lastPlay = view.events.findLast((e) => e.type === "play");
  const lastTile = lastPlay && typeof lastPlay.value === "string" ? lastPlay.value.split("-").map(Number) : null;
  const lastKey = lastTile ? Math.min(...lastTile) * 7 + Math.max(...lastTile) : -1;
  const from = lastPlay ? relative(view, lastPlay.seat) : 0;
  // Taş oynayanın tarafından gelir: ben alttan, karşımdaki üstten, yandakiler yandan.
  const entry = from === 0 ? "bottom" : view.players === 2 || from === 2 ? "top" : from === 1 ? "right" : "left";

  const pad = 0.35;
  const box = layout ? { w: Math.max(layout.box.w, landscape ? 13 : 9), h: Math.max(layout.box.h, landscape ? 6 : 8) } : { w: 9, h: 8 };
  const center = layout ? { x: layout.box.x + layout.box.w / 2, y: layout.box.y + layout.box.h / 2 } : { x: 0, y: 0 };
  const viewBox = [center.x - box.w / 2 - pad, center.y - box.h / 2 - pad, box.w + pad * 2, box.h + pad * 2].map((v) => v * 40).join(" ");

  const allies = dominoAllies(view.rules, view.players, view.me);
  const plate = (seat: number) => (
    <Plate key={seat} view={view} seats={seats} seat={seat} score={view.scores[seat]!}>
      <span className={d.state}>
        {dominoTeams(view.rules, view.players) && allies.includes(seat) ? `${t.partner} · ` : ""}
        {format(strings.yuzBir.tiles, { n: view.counts[seat]! })}
      </span>
    </Plate>
  );
  const others = Array.from({ length: view.players - 1 }, (_, i) => (view.me + view.players - 1 - i) % view.players);

  let status = "";
  if (canDraw) status = t.mustDraw;
  else if (mustPass) status = t.mustPass;
  else if (canAct && view.opener !== null) status = format(t.mustOpen, { tile: nameOf(view.opener) });
  else if (closing) status = t.lastTile;
  else if (canAct) status = selected === null ? t.pick : ends.length > 1 ? t.pickEnd : t.tapAgain;
  else if (view.turn !== null) status = format(strings.tables.playing, { name: seats.names[view.turn]! });

  const target = (end: DominoEnd) => {
    if (!layout || selected === null || !ends.includes(end)) return null;
    return (
      <g
        className={d.target}
        data-solid
        role="button"
        tabIndex={0}
        aria-label={end === "left" ? t.putLeft : t.putRight}
        style={place(layout.ends[end])}
        onClick={() => play(selected, end)}
        onKeyDown={(e: KeyboardEvent) => (e.key === "Enter" || e.key === " ") && play(selected, end)}
      >
        <rect x={-19} y={-39} width={38} height={78} rx={6} />
        <path d="M0 -12v24M-12 0h24" />
      </g>
    );
  };

  return (
    <>
      <div className={d.others} data-players={view.players}>
        {others.map(plate)}
      </div>
      <div className={d.play}>
        <svg className={d.chain} viewBox={viewBox} role="group" aria-label={view.chain.length === 0 ? t.emptyChain : format(t.chain, { n: view.chain.length, left: view.chain[0]!.a, right: view.chain.at(-1)!.b })}>
          {layout &&
            view.chain.map((p, i) => (
              <g key={p.tile} className={d.placed} data-solid style={place(layout.spots[i]!)}>
                <g className={p.tile === lastKey ? d.fresh : undefined} data-entry={entry} key={p.tile === lastKey ? "new" : "old"}>
                  <DominoShape a={p.a} b={p.b} />
                </g>
              </g>
            ))}
          {target("left")}
          {target("right")}
        </svg>
        {view.rules.draw && (view.players < 4 || view.stock > 0) && (
          <span className={d.stock} data-solid role="img" aria-label={format(t.stockLabel, { n: view.stock })}>
            <span className={d.back} data-n={view.stock} />
          </span>
        )}
      </div>
      <div className={s.status}>
        <MeChip view={view} seats={seats} label={seats.names[view.me]!}>
          {format(strings.scoreLine, { n: view.scores[view.me]! })}
        </MeChip>
        <ReactionSlot />
        <p className={[s.statusText, canAct ? s.statusMine : ""].join(" ")} role="status">
          {status}
        </p>
      </div>
      <div className={[d.hand, view.turn === view.me ? s.handTurn : ""].join(" ")} role="group" aria-label={t.hand} data-count={view.hand.length > 9 ? "many" : "few"} data-fan>
        {view.hand.map((tile) => {
          const fits = plays.some((p) => p.tile === tile);
          return (
            <button
              key={tile}
              type="button"
              data-tile={tile}
              className={[d.handTile, tile === selected ? d.chosen : "", canAct && !fits && plays.length > 0 ? d.dim : "", hint?.type === "play" && hint.tile === tile ? d.hinted : ""].join(" ")}
              aria-pressed={tile === selected}
              aria-label={`${nameOf(tile)}${fits ? `, ${t.fits}` : ""}`}
              onClick={() => tap(tile)}
            >
              <DominoFace tile={tile} />
            </button>
          );
        })}
      </div>
      <div className={s.actions}>
        {available && (
          <button type="button" className={s.small} disabled={!canAct || plays.length === 0} onClick={show}>
            {strings.tables.hint}
          </button>
        )}
        {canDraw ? (
          <button type="button" className={s.main} onClick={() => act({ type: "draw" })}>
            {t.draw}
          </button>
        ) : mustPass ? (
          <button type="button" className={s.main} onClick={() => act({ type: "pass" })}>
            {strings.tables.pass}
          </button>
        ) : ends.length > 1 && view.chain.length > 0 ? (
          <>
            <button type="button" className={s.main} onClick={() => play(selected!, "left")}>
              {format(t.toLeft, { n: view.chain[0]!.a })}
            </button>
            <button type="button" className={s.main} onClick={() => play(selected!, "right")}>
              {format(t.toRight, { n: view.chain.at(-1)!.b })}
            </button>
          </>
        ) : (
          <button type="button" className={[s.main, closing ? s.finish : canAct ? "" : s.idle].join(" ")} disabled={selected === null} onClick={() => play(selected!, ends[0]!)}>
            {closing ? strings.okey.finishHand : t.put}
          </button>
        )}
      </div>
    </>
  );
}

/** El özeti: kimde ne kaldı. */
export function DominoReveal({ view, names }: { view: DominoView; names: readonly string[] }) {
  if (!view.shown) return null;
  return (
    <div className={d.reveal}>
      {view.shown.map((tiles, seat) =>
        tiles.length === 0 ? null : (
          <div key={seat} className={d.revealRow}>
            <span>{format(t.leftOver, { name: names[seat]!, n: pipSum(tiles) })}</span>
            <span role="img" aria-label={tiles.map(nameOf).join(", ")}>
              {[...tiles].sort((a, b) => Number(isDouble(b)) - Number(isDouble(a))).map((tile) => (
                <DominoFace key={tile} tile={tile} />
              ))}
            </span>
          </div>
        ),
      )}
    </div>
  );
}
