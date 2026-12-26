import {
  WILD,
  absolute,
  arrangeRack,
  canDrawKastet,
  faceOf,
  kastetMeld,
  kastetPartners,
  kastetPenalty,
  kastetProblem,
  moveOnRack,
  partnerOf,
  placeKastet,
  rearrangeRack,
  type KastetMove,
  type KastetView,
} from "@king/games";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { useFlightHints } from "../../../components/flight/Flights";
import { format, strings } from "../../../i18n";
import { ReactionSlot } from "../../reactions/ReactionSlot";
import { useFitTiles } from "../fitTiles";
import { useHint } from "../useHint";
import { MeChip, Plate } from "../Plate";
import { Rack } from "../Rack";
import s from "../Tables.module.css";
import { Indicator, TileBack, TileFace } from "../Tile";
import { tileFlights } from "../tileFlights";
import ti from "../Tiles.module.css";
import { tileName } from "../tiles";
import type { BoardProps } from "../types";
import { useRack, useRackShape } from "../useRack";
import k from "./Kastet.module.css";
import { readyMelds } from "./ready";

const t = strings.kastet;
type Groups = readonly (readonly number[])[];

/**
 * Kastet masası: yer herkesin. "Yere indir" ıstakadaki hazır perleri (taş seçiliyse seçilenleri, gerekirse yeri
 * yeniden dizerek) indirir; perin bir taşı ortaya sürüklenince bütün per iner. Taş yanan pere de eklenir, yerdeki
 * taşlarla yeni per de kurulur; hepsi "Onayla"ya kadar geri alınabilir.
 */
export function KastetBoard({ view, seats, canAct, act, say }: BoardProps<KastetView, KastetMove>) {
  const [ROWS, COLS] = useRackShape([3, 10], [2, 14]);
  const { okey } = view;
  const base = useMemo<Groups>(() => view.table.map((g) => g.tiles), [view.table]);
  /** Onaylanmamış diziliş ve geri alınacak adımlar. */
  const [draft, setDraft] = useState<{ view: KastetView; steps: readonly Groups[] } | null>(null);
  const steps = canAct && draft?.view === view ? draft.steps : [];
  const groups = steps.at(-1) ?? base;
  const down = new Set(groups.flat());
  const left = view.hand.filter((x) => !down.has(x));
  const [slots, setSlots] = useRack(`kastet-${view.round}`, left, () => arrangeRack(left, okey, "melds", ROWS, COLS, "tiles", false), ROWS, COLS);
  const [picked, setPicked] = useState<readonly number[]>([]);
  const selected = canAct ? picked.filter((x) => left.includes(x) || down.has(x)) : picked.filter((x) => view.hand.includes(x));
  const ready = useMemo(() => readyMelds(slots, COLS, okey), [slots, COLS, okey]);
  const { available, show, hint } = useHint<KastetMove>("kastet", view, "hard");
  useFlightHints(tileFlights(view));
  const playRef = useRef<HTMLDivElement>(null);
  useFitTiles(playRef);

  const change = (next: Groups) => {
    setDraft({ view, steps: [...steps, next.filter((g) => g.length > 0)] });
    setPicked([]);
  };
  /** Seçilenler bulundukları yerden çıkarılmış hâli. */
  const without = groups.map((g) => g.filter((x) => !selected.includes(x)));
  const fits = (i: number) => selected.length > 0 && !groups[i]!.some((x) => selected.includes(x)) && kastetMeld([...without[i]!, ...selected], okey) !== null;
  const addTo = (i: number, tiles: readonly number[]) => change(groups.map((g, at) => (at === i ? kastetMeld([...g.filter((x) => !tiles.includes(x)), ...tiles], okey)!.tiles : g.filter((x) => !tiles.includes(x)))));
  const newGroup = () => change([...without, kastetMeld(selected, okey)?.tiles ?? selected]);
  const smart = (tiles: readonly number[]) => {
    const next = placeKastet(groups, tiles, okey);
    if (next) change(next);
    else say(tiles.length === 1 ? t.noPlaceOne : t.noPlace);
  };
  /** Istakadan ortaya bırakılan taş: uyduğu pere tek başına; yoksa seçilenlerle ya da hazır periyle birlikte iner. */
  const landing = (tile: number, target: string): { readonly group: number | null; readonly tiles: readonly number[] } => {
    const i = target.startsWith("group:") ? Number(target.slice(6)) : -1;
    if (i >= 0 && kastetMeld([...groups[i]!, tile], okey)) return { group: i, tiles: [tile] };
    if (selected.length > 1 && selected.includes(tile)) return { group: null, tiles: selected.filter((x) => left.includes(x)) };
    return { group: null, tiles: ready.find((g) => g.includes(tile)) ?? [tile] };
  };
  const toggle = (tile: number) => setPicked(selected.includes(tile) ? selected.filter((x) => x !== tile) : [...selected, tile]);

  const problem = steps.length > 0 ? kastetProblem(view.table, view.hand, groups, okey) : null;
  /** Son taşlarım da yerde: onaylayınca el biter. */
  const closing = steps.length > 0 && problem === null && left.length === 0;
  const canDraw = canDrawKastet(view);
  /** Seçim yokken "Yere indir": ıstakadaki hazır perlerin hepsi. */
  const canLay = canAct && selected.length === 0 && ready.length > 0;
  const onlyHand = selected.length > 0 && selected.every((x) => left.includes(x));
  const fresh = new Set(steps.length > 0 ? view.hand.filter((x) => down.has(x)) : view.laid && view.laid.seat !== view.me ? view.laid.tiles : []);

  const confirm = () => {
    if (problem === "meld") return say(t.broken);
    if (problem) return say(problem === "full" ? t.tableFull : t.layOne);
    act({ type: "lay", groups });
  };
  // İpucu: yere konacak varsa taslağa dizer (onay yine oyuncuda), yoksa çekmesini söyler.
  const [hinted, setHinted] = useState<KastetMove | null>(null);
  if (hint !== null && hint !== hinted) {
    setHinted(hint);
    if (hint.type === "lay") {
      setDraft({ view, steps: [hint.groups] });
      setPicked([]);
    }
  }
  const drawBest = hint !== null && hint.type !== "lay";

  let status = "";
  if (canAct) {
    if (steps.length > 0) status = problem === "meld" ? t.broken : closing ? t.finishHint : problem === null ? t.confirmHint : t.layOne;
    else if (drawBest) status = t.nothingToLay;
    else status = selected.length > 0 ? t.placeHint : ready.length > 0 ? t.readyHint : canDraw ? t.turnHint : t.passHint;
  } else if (view.turn !== null) status = format(strings.tables.playing, { name: seats.names[view.turn]! });

  const partners = kastetPartners(view.rules, view.players);
  const plate = (seat: number) => (
    <Plate key={seat} view={view} seats={seats} seat={seat} score={view.scores[seat]!}>
      <span className={k.state}>
        {partners && seat === partnerOf(view.me) ? `${strings.domino.partner} · ` : ""}
        {format(strings.yuzBir.tiles, { n: view.handCounts[seat]! })}
      </span>
    </Plate>
  );
  const others = Array.from({ length: view.players - 1 }, (_, i) => absolute(view, view.players - 1 - i));

  return (
    <>
      <div className={k.others} data-players={view.players}>
        {others.map(plate)}
      </div>
      <div className={k.play} ref={playRef}>
        <ul className={[k.table, ti.fit].join(" ")} aria-label={t.table} data-fit data-drop="table" data-zone="table" data-fan tabIndex={0}>
          {groups.map((group, i) => {
            const valid = kastetMeld(group, okey) !== null;
            const target = canAct && fits(i);
            const faces = group.map((tile) => (
              <span key={tile} className={[k.tile, selected.includes(tile) ? k.chosen : "", fresh.has(tile) ? k.fresh : ""].join(" ")}>
                {faceOf(tile, okey) === WILD ? <TileBack fly={tile} className={ti.turned} /> : <TileFace tile={tile} okey={okey} label={false} fly />}
              </span>
            ));
            return (
              <li key={view.table.find((g) => g.tiles.some((x) => group.includes(x)) && groups.findIndex((other) => other.some((x) => g.tiles.includes(x))) === i)?.id ?? `n${i}`} className={[k.group, valid ? "" : k.bad].join(" ")} style={{ "--n": group.length } as CSSProperties} data-drop={`group:${i}`}>
                {target ? (
                  <button type="button" className={[k.whole, k.target].join(" ")} aria-label={format(t.addTo, { tiles: group.map((x) => tileName(x, okey)).join(", ") })} onClick={() => addTo(i, selected)}>
                    {faces}
                  </button>
                ) : canAct ? (
                  group.map((tile, n) => (
                    <button key={tile} type="button" className={k.pick} aria-pressed={selected.includes(tile)} aria-label={format(t.tableTile, { tile: tileName(tile, okey) })} onClick={() => toggle(tile)}>
                      {faces[n]}
                    </button>
                  ))
                ) : (
                  <span className={k.whole} role="img" aria-label={group.map((x) => tileName(x, okey)).join(", ")}>
                    {faces}
                  </span>
                )}
              </li>
            );
          })}
          {groups.length === 0 && <li className={k.empty}>{t.emptyTable}</li>}
        </ul>
        <div className={k.side}>
          <span className={ti.indicator} data-anchor="deck" role="img" aria-label={format(strings.okey.pile, { n: view.pileCount })}>
            <TileBack />
            <span className={ti.caption}>{format(strings.okey.pileCount, { n: view.pileCount })}</span>
          </span>
          <Indicator view={view} />
        </div>
      </div>
      <div className={s.status}>
        <MeChip view={view} seats={seats} label={seats.names[view.me]!}>
          {format(strings.scoreLine, { n: view.scores[view.me]! })} <span className={s.liveCount}>{format(t.inHand, { n: kastetPenalty(left, okey) })}</span>
        </MeChip>
        <ReactionSlot />
        <p className={[s.statusText, canAct ? s.statusMine : ""].join(" ")} role="status">
          {status}
        </p>
      </div>
      <Rack
        turn={view.turn === view.me}
        slots={slots}
        cols={COLS}
        okey={okey}
        selected={selected.filter((x) => left.includes(x))}
        fresh={view.drawn}
        onSelect={toggle}
        onMove={(a, b) => {
          setPicked([]);
          setSlots(moveOnRack(slots, a, b, COLS));
        }}
        onDrop={(tile, target) => {
          if (!canAct) return say(strings.okey.notYourTurn);
          const { group, tiles } = landing(tile, target);
          if (group !== null) addTo(group, tiles);
          else smart(tiles);
        }}
        together={(tile, target) => (canAct ? landing(tile, target).tiles : [])}
      />
      <div className={s.actions}>
        {steps.length > 0 && (
          <button type="button" className={s.small} onClick={() => setDraft({ view, steps: steps.slice(0, -1) })}>
            {strings.tavla.undo}
          </button>
        )}
        {steps.length === 0 && selected.length === 0 && (
          <button type="button" className={s.small} onClick={() => setSlots(rearrangeRack(slots, left, okey, "melds", ROWS, COLS, "tiles", false))}>
            {strings.okey.arrangeMelds}
          </button>
        )}
        {available && steps.length === 0 && selected.length === 0 && (
          <button type="button" className={s.small} disabled={!canAct} onClick={show}>
            {strings.tables.hint}
          </button>
        )}
        {canAct && selected.length > 0 && (
          <button type="button" className={onlyHand ? s.small : s.main} onClick={newGroup}>
            {t.newGroup}
          </button>
        )}
        {canAct && onlyHand ? (
          <button type="button" className={s.main} onClick={() => smart(selected)}>
            {t.place}
          </button>
        ) : steps.length > 0 && selected.length === 0 ? (
          <button type="button" className={[s.main, closing ? s.finish : ""].join(" ")} onClick={confirm}>
            {closing ? strings.okey.finishHand : t.confirm}
          </button>
        ) : (
          selected.length === 0 && (
            <button type="button" className={canLay ? s.small : [s.main, canAct ? "" : s.idle].join(" ")} disabled={!canAct} onClick={() => act({ type: canDraw ? "draw" : "pass" })}>
              {canDraw ? strings.okey.drawButton : strings.tables.pass}
            </button>
          )
        )}
        {canLay && (
          <button type="button" className={steps.length > 0 ? s.small : s.main} onClick={() => change([...groups, ...ready])}>
            {t.place}
          </button>
        )}
      </div>
    </>
  );
}

/** El özeti: kimin elinde ne kaldı. */
export function KastetReveal({ view, names }: { view: KastetView; names: readonly string[] }) {
  if (!view.hands) return null;
  return (
    <div className={k.reveal}>
      {view.hands.map((tiles, seat) =>
        tiles.length === 0 ? null : (
          <div key={seat}>
            <span>{format(strings.domino.leftOver, { name: names[seat]!, n: kastetPenalty(tiles, view.okey) })}</span>
            <span className={k.revealTiles}>
              {tiles.map((tile) => (
                <TileFace key={tile} tile={tile} okey={view.okey} />
              ))}
            </span>
          </div>
        ),
      )}
    </div>
  );
}
