import {
  absolute,
  arrangeRack,
  rearrangeRack,
  WILD,
  discardFine,
  faceOf,
  fittingMeld,
  handPairs,
  kindOf,
  layProblem,
  limitReached,
  leftDiscard,
  moveOnRack,
  placesFor,
  rackChains,
  rackGroups,
  readGroups,
  swapFor,
  swappableMeld,
  type ChainStep,
  type MeldEnd,
  type TableMeld,
  type YuzBirMove,
  type YuzBirView,
} from "@king/games";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { paceOf } from "../../../game/motion";
import { format, strings } from "../../../i18n";
import { Plate } from "../Plate";
import { Rack } from "../Rack";
import s from "../Tables.module.css";
import { DiscardStack, Indicator, TileBack, TileFace } from "../Tile";
import { useFlightHints } from "../../../components/flight/Flights";
import { tileFlights } from "../tileFlights";
import ti from "../Tiles.module.css";
import { kindName, tileName } from "../tiles";
import type { BoardProps } from "../types";
import { useLandscape } from "../../../game/useLandscape";
import { useFitTiles } from "../fitTiles";
import { meldsInRack } from "../meldsInRack";
import { useRack, useRackShape } from "../useRack";
import { DiscardHistory, PeekButton } from "../DiscardHistory";
import y from "./YuzBir.module.css";
import { ReactionSlot } from "../../reactions/ReactionSlot";
import { Countdown } from "../../table/Table";

const t = strings.yuzBir;

/**
 * Istakada yan yana duran taşlardan yere konabilecek olanlar ve sayaç. Perlerin arasında boşluk gerekmez:
 * dar ıstakada perin yanına değen taş hesabı bozmaz (`meldsInRack`). `wildPairs`: çifte gidiliyor, okey yanındaki
 * taşın eşi sayılır (çekilen taş okeyli çiftin yanına düşünce çift bozulmasın).
 */
export function layable(view: YuzBirView, slots: readonly (number | null)[], cols: number, wildPairs = false) {
  const melds = meldsInRack(slots, cols, (tiles) => {
    const laying = readGroups([tiles], view.okey);
    return laying && { meld: { tiles: [...tiles], points: laying.points }, value: laying.points };
  });
  const pairs = rackGroups(slots, cols).flatMap((g) => {
    // Çift diz yan yana dizebilir: iki taşlık grup ya da aralıksız çiftler.
    const list: number[][] = [];
    for (let i = 0; i + 1 < g.length; i += 2) list.push([g[i]!, g[i + 1]!]);
    if (g.length % 2 === 0 && readGroups(list, view.okey)) return list;
    // Araya başka taş karışmışsa eş komşular: en çok çift veren bölünme, eşitse soldaki.
    const mates = (a: number, b: number) => (wildPairs || (kindOf(a) !== view.okey && kindOf(b) !== view.okey)) && readGroups([[a, b]], view.okey) !== null;
    const best: number[][][] = [[], []];
    for (let end = 2; end <= g.length; end++) {
      const [a, b] = [g[end - 2]!, g[end - 1]!];
      const before = best[end - 2]!;
      best.push(mates(a, b) && before.length + 1 > best[end - 1]!.length ? [...before, [a, b]] : best[end - 1]!);
    }
    return best[g.length]!;
  });
  return {
    melds: melds.map((m) => m.tiles),
    pairs,
    /** Her perin puanı (`melds` sırasıyla) ve toplamı. */
    values: melds.map((m) => m.points),
    points: melds.reduce((sum, m) => sum + m.points, 0),
  };
}

/** Yerdeki bir per (ya da çift): seçili taş işliyorsa ya da okeyini alıyorsa parlar, dokununca işler/alır. */
function MeldItem({
  view,
  meld,
  names,
  target,
  chained,
  onTarget,
}: {
  view: YuzBirView;
  meld: TableMeld;
  names: readonly string[];
  target: number | null;
  /** Istakada okeyle yan yana duran taşlar bu pere işliyor. */
  chained: boolean;
  onTarget(meld: TableMeld): void;
}) {
  const ends = target === null ? [] : placesFor(meld, target, view.okey);
  const swap = target !== null && swapFor(meld, target, view.okey) !== null;
  // Okey gerçek masadaki gibi ters konur: ıstakadaki gibi rakamsız yüzü (arkası) görünür.
  const tiles = (
    <span className={ti.group} data-size={meld.tiles.length}>
      {meld.tiles.map((tile) =>
        faceOf(tile, view.okey) === WILD ? (
          <TileBack key={tile} fly={tile} className={ti.turned} />
        ) : (
          <TileFace key={tile} tile={tile} okey={view.okey} label={false} fly />
        ),
      )}
    </span>
  );
  const label = format(t.meldOf, {
    name: names[meld.seat]!,
    tiles: meld.faces
      .map((face, i) => (faceOf(meld.tiles[i]!, view.okey) === WILD ? format(strings.tiles.wildAs, { tile: kindName(face) }) : kindName(face)))
      .join(", "),
  });
  return (
    <li style={{ "--n": meld.tiles.length } as CSSProperties} data-drop={`meld:${meld.id}`}>
      {ends.length > 0 || swap || chained ? (
        <button
          type="button"
          className={[y.meld, y.target].join(" ")}
          aria-label={format(swap ? t.swapAt : t.addTo, { meld: label })}
          onClick={() => onTarget(meld)}
        >
          {tiles}
        </button>
      ) : (
        <span className={y.meld} role="img" aria-label={label}>
          {tiles}
        </span>
      )}
    </li>
  );
}

/**
 * Yerde yeni inen ya da taş işlenen per kaydırılan listede görünmüyorsa liste onu gösterecek kadar kayar
 * (yeni çiftler en altta görünür). Uçuşlar DOM değişikliğinden sonra ölçüldüğü için (Flights), taş
 * görünen yerine uçar; yoksa liste dışında, ıstakanın üstüne iner.
 */
function useRevealChanged(box: RefObject<HTMLElement | null>, table: readonly TableMeld[]) {
  const seen = useRef<ReadonlyMap<number, number> | null>(null);
  useLayoutEffect(() => {
    const before = seen.current;
    seen.current = new Map(table.map((m) => [m.id, m.tiles.length]));
    if (before === null || box.current === null) return;
    for (const meld of table) {
      if (before.get(meld.id) === meld.tiles.length) continue;
      const item = box.current.querySelector<HTMLElement>(`[data-drop="meld:${meld.id}"]`);
      const list = item?.closest("ul");
      if (!item || !list) continue;
      const [a, b] = [item.getBoundingClientRect(), list.getBoundingClientRect()];
      if (a.bottom > b.bottom) list.scrollTop += a.bottom - b.bottom + 6;
      else if (a.top < b.top) list.scrollTop -= b.top - a.top + 6;
    }
  }, [box, table]);
}

/** Yerdeki perler; çift açan olunca çiftler sağda ayrı sütunda. */
function Melds({
  view,
  names,
  target,
  chained,
  onTarget,
  helps,
}: {
  view: YuzBirView;
  names: readonly string[];
  target: number | null;
  chained: readonly number[];
  onTarget(meld: TableMeld): void;
  helps: boolean;
}) {
  if (view.table.length === 0 && !helps) return <ul className={y.melds} aria-label={t.table} data-zone="table" />;
  if (view.table.length === 0)
    return (
      <p className={y.empty}>
        {format(t.emptyTable, {
          points: view.need.points,
          pairs: view.need.pairs,
        })}
      </p>
    );
  const melds = view.table.filter((m) => m.type !== "pair");
  const pairs = view.table.filter((m) => m.type === "pair");
  const item = (meld: TableMeld) => <MeldItem key={meld.id} view={view} meld={meld} names={names} target={target} chained={chained.includes(meld.id)} onTarget={onTarget} />;
  return (
    <>
      <ul className={[y.melds, ti.fit].join(" ")} aria-label={t.table} tabIndex={0} data-fit data-zone="table">
        {melds.map(item)}
      </ul>
      {pairs.length > 0 && (
        <section className={y.pairs} aria-label={t.pairsTable}>
          <h3 className={y.pairsTitle} aria-hidden="true">
            {t.pairsTitle}
          </h3>
          <ul className={ti.fit} tabIndex={0} data-fit data-columns={3}>
            {pairs.map(item)}
          </ul>
        </section>
      )}
    </>
  );
}

/** 101 masası: üstte oyuncular, ortada açılan perler, altında deste, en altta üç sıralı ıstaka. */
export function YuzBirBoard({ view, seats, canAct, act, say, settings }: BoardProps<YuzBirView, YuzBirMove>) {
  // Dikeyde 3×10 (büyük kartta da: her sırada bir boş yer daha), yatayda gerçek ıstaka gibi 2×15.
  const landscape = useLandscape();
  const [ROWS, COLS] = useRackShape([3, 10], [3, 10]);
  const [slots, setSlots, mode] = useRack(
    `yuzBir-${view.round}`,
    view.hand,
    () => arrangeRack(view.hand, view.okey, "melds", ROWS, COLS, "points", false),
    ROWS,
    COLS,
  );
  const [picked, setPicked] = useState<number | null>(null);
  const [peek, setPeek] = useState(false);
  /** Ceza uyarısı gösterilen taş: ikinci "At" cezayı kabul eder. */
  const [warned, setWarned] = useState<number | null>(null);
  const selected = picked !== null && view.hand.includes(picked) ? picked : null;
  const ready = useMemo(() => layable(view, slots, COLS, mode === "pairs"), [view, slots, COLS, mode]);

  const drawing = canAct && view.step === "draw";
  const playing = canAct && view.step === "play";
  const open = view.opened[view.me] ?? null;
  /** Elimde tek taş kaldı: onu atınca el biter, ana düğme "At" yerine "Eli bitir" der. */
  const lastTile = playing && view.must === null && view.hand.length === 1 ? view.hand[0]! : null;
  const left = leftDiscard(view);
  const leftSeat = (view.me + view.players - 1) % view.players;
  // Geri konan taş bu turda yeniden alınamaz (`left` null) ama yerinde durur.
  const leftTop = view.discards[leftSeat]!.at(-1) ?? null;
  useFlightHints(tileFlights(view));
  const tableBox = useRef<HTMLDivElement>(null);
  // Önce boy, sonra kaydırma: görünmeyen per yeni boya göre aranır.
  useFitTiles(tableBox);
  useRevealChanged(tableBox, view.table);
  const [right, across] = [absolute(view, 1), absolute(view, 2)];

  const pick = (tile: number | null) => {
    setPicked(tile);
    setWarned(null);
  };

  // Sayaç, çizgiler ve "Aç" hep aynı türü sayar: son basılan düğmeninkini ("Seri diz" per, "Çift diz" çift). Düğmeye
  // hiç basılmadıysa per; ıstakada hiç per yokken en az üç çift duruyorsa çift. Açtıktan sonra açtığı tür; per açan,
  // yerde çift varken "Çift diz" derse çift.
  const byPairs =
    open === null
      ? mode === null
        ? ready.melds.length === 0 && ready.pairs.length >= 3
        : mode === "pairs"
      : open === "pairs" || (mode === "pairs" && view.opened.includes("pairs"));

  // Yere konabilecek gruplar: per açan, yerde çift varsa öbür türü de indirebilir.
  const test = (groups: number[][]) => (groups.length > 0 && layProblem(view, groups) === null ? groups : null);
  const [counted, other] = byPairs ? [ready.pairs, ready.melds] : [ready.melds, ready.pairs];
  const lay = !playing ? null : (test(counted) ?? (open === "melds" ? test(other) : null));

  const discard = (tile: number) => {
    if (!playing) return say(drawing ? strings.okey.drawFirst : strings.okey.notYourTurn);
    if (view.must !== null) return say(format(t.useIt, { tile: tileName(view.must, view.okey) }));
    const fine = discardFine(view, tile);
    // Uyarı Ayarlar'dan kapatılabilir ("101'de işler taş uyarısı").
    if (fine !== null && warned !== tile && settings.yuzBirWarn) {
      setPicked(tile);
      setWarned(tile);
      return say(fine === "okey" ? t.warnOkey : fine === "fits" ? t.warnFits : t.warnSwap);
    }
    pick(null);
    act({ type: "discard", tile });
  };
  const add = (tile: number, meld: TableMeld, end: MeldEnd) => {
    if (!playing) return say(drawing ? strings.okey.drawFirst : strings.okey.notYourTurn);
    if (open === null) return say(t.openFirst);
    if (view.hand.length < 2) return say(t.keepLast);
    pick(null);
    act({ type: "add", tile, meld: meld.id, end });
  };
  const swap = (tile: number, meld: TableMeld) => {
    if (!playing) return say(drawing ? strings.okey.drawFirst : strings.okey.notYourTurn);
    if (open === null) return say(t.openFirst);
    pick(null);
    act({ type: "swap", tile, meld: meld.id });
  };
  // Sırayla işleme: "Hepsini işle" ya da okeyle yan yana duran taşlar (`queue`). `hand`: önceki taş inince elde kalacak sayı.
  const [auto, setAuto] = useState<{ hand: number; meld?: number; queue?: readonly ChainStep[] } | null>(null);
  // Okeyle yan yana duran taşlar yere işliyor mu (7-8-9'a okey ile 11). Taşlar kendi başına per ise önce "Yere indir".
  const chains = playing && open !== null && lay === null && auto === null ? rackChains(view.table, rackGroups(slots, COLS), view.okey, view.hand.length) : [];
  const chainTiles = chains[0]?.steps.map((step) => step.tile) ?? [];
  /** Seçili taş o grubun içinde (ya da hiç seçim yok): düğme ve parlayan perler grubun tamamını işler. */
  const chainPicked = selected !== null && chainTiles.includes(selected);
  const runChain = ({ meld, steps }: (typeof chains)[number]) => {
    const [first, ...queue] = steps;
    pick(null);
    setAuto({ hand: view.hand.length - 1, meld: meld.id, queue });
    act({ type: "add", tile: first!.tile, meld: meld.id, end: first!.end });
  };
  /** Parlayan pere dokunuş: okeyini alabiliyorsa alır, yoksa işler. */
  const onTarget = (meld: TableMeld) => {
    const chain = selected === null || chainPicked ? chains.find((c) => c.meld.id === meld.id) : undefined;
    if (chain) return runChain(chain);
    if (selected === null) return;
    if (swapFor(meld, selected, view.okey) !== null) return swap(selected, meld);
    const [end] = placesFor(meld, selected, view.okey);
    if (end !== undefined) add(selected, meld, end);
  };
  const drop = (tile: number, target: string) => {
    if (target === "discard") return discard(tile);
    const meld = view.table.find((m) => `meld:${m.id}` === target);
    if (!meld) return;
    if (swapFor(meld, tile, view.okey) !== null) return swap(tile, meld);
    const [end] = placesFor(meld, tile, view.okey);
    const chain = chainTiles.includes(tile) ? chains.find((c) => c.meld.id === meld.id) : undefined;
    if (end !== undefined) add(tile, meld, end);
    // Tek başına işlemeyen taş yanındaki okeyle birlikte gider.
    else if (chain) runChain(chain);
    else say(limitReached(meld, tile, view.okey) ? t.addLimit : t.doesNotFit);
  };
  const arrange = (mode: "melds" | "pairs") => setSlots(rearrangeRack(slots, view.hand, view.okey, mode, ROWS, COLS, "points", false), mode);

  // Okey birden çok pere uyuyorsa düğme rastgele birini seçmesin: oyuncu pere dokunur.
  const wildChoice = playing && open !== null && selected !== null && view.hand.length > 1 && kindOf(selected) === view.okey && view.table.filter((m) => placesFor(m, selected, view.okey).length > 0).length > 1;
  const canAdd = playing && open !== null && selected !== null && view.hand.length > 1 && !wildChoice ? fittingMeld(view.table, selected, view.okey) : null;
  const canSwap = playing && open !== null && selected !== null ? swappableMeld(view.table, selected, view.okey) : null;
  // Seçim yokken de elde yerdeki okeyi alan taş varsa "Okeyi al" görünür (düğme fark edilsin).
  const swapAny = (() => {
    if (!playing || open === null || canSwap !== null) return null;
    for (const tile of view.hand) {
      const meld = swappableMeld(view.table, tile, view.okey);
      if (meld) return { tile, meld };
    }
    return null;
  })();

  // "Hepsini işle": önce eldeki çiftler iner (yerde çift varsa ya da çift açtıysa), sonra işleyen taşlar (okey hariç)
  // birer birer yerdeki perlere konur; son taş atılmak için kalır.
  const nextAdd = (): YuzBirMove | null => {
    if (!playing || open === null || view.hand.length < 2) return null;
    const pairs = handPairs(view);
    if (pairs) return { type: "lay", groups: pairs };
    for (const tile of view.hand) {
      if (kindOf(tile) === view.okey) continue;
      const place = fittingMeld(view.table, tile, view.okey);
      if (place) return { type: "add", tile, meld: place.meld.id, end: place.end };
    }
    return null;
  };
  const addable = nextAdd();
  // Seçili taş (seçim yoksa eldeki bir taş) uyuyor ama bu turun işleme sınırı doldu: düğmenin neden çıkmadığı söylenir.
  const limited = playing && open !== null && (selected !== null ? [selected] : addable === null ? view.hand : []).some((tile) => kindOf(tile) !== view.okey && view.table.some((m) => limitReached(m, tile, view.okey)));
  /** Sıradaki taş hâlâ işliyorsa işlenir; masa değiştiyse durur. */
  const nextStep = (): YuzBirMove | null => {
    if (auto?.queue === undefined) return nextAdd();
    const [step] = auto.queue;
    const meld = view.table.find((m) => m.id === auto.meld);
    if (!playing || !step || !meld || !view.hand.includes(step.tile) || !placesFor(meld, step.tile, view.okey).includes(step.end)) return null;
    return { type: "add", tile: step.tile, meld: meld.id, end: step.end };
  };
  const chainReady = chains.length > 0 && (chainPicked || (selected === null && addable === null && swapAny === null));
  const canUndo = playing && view.canUndo && auto === null;
  const pace = paceOf(settings);
  useEffect(() => {
    // Önceki işleme yere inene (el kısalana) dek beklenir; sonra sıradaki taş, aralarında kısa bir bekleme.
    if (auto === null || (playing && view.hand.length > auto.hand)) return;
    const id = setTimeout(() => {
      const next = nextStep();
      if (next === null) return setAuto(null);
      setAuto({ ...auto, hand: view.hand.length - 1, ...(auto.queue && { queue: auto.queue.slice(1) }) });
      act(next);
    }, 220 * pace);
    return () => clearTimeout(id);
  });

  // Durum satırı varsayılan ayarda gizli: sınır dolunca neden bir kez de bildirimle söylenir.
  const told = useRef(false);
  useEffect(() => {
    if (auto !== null) return;
    if (limited && !told.current) say(t.addLimit);
    told.current = limited;
  });

  // Istakadaki taşa dokunuş: Ayarlar → "Kart ve taş nasıl oynanır". Tek dokunuşta sıra bendeyse taş atılır;
  // dokun-seçte seçili taşa ikinci dokunuş atar; sürüklemede dokunuş yalnız seçer.
  const tapTile = (tile: number) => {
    if (playing && (settings.playStyle === "oneTap" || (settings.playStyle === "tap" && tile === selected))) return discard(tile);
    pick(tile === selected ? null : tile);
  };

  let status: string;
  if (drawing) status = view.declined ? t.drawPile : strings.okey.draw;
  else if (playing && view.must !== null) status = format(t.useIt, { tile: tileName(view.must, view.okey) });
  else if (lastTile !== null) status = t.lastTile;
  else if (playing && selected !== null && warned === selected) {
    const fine = discardFine(view, selected);
    status = fine === "okey" ? t.warnOkeyStatus : fine === "swap" ? t.warnSwapStatus : t.warnFitsStatus;
  }
  else if (chainReady) status = t.tapChain;
  else if (wildChoice) status = t.pickMeld;
  else if (playing && selected !== null) status = canSwap ? t.tapSwap : canAdd ? t.tapMeld : limited ? t.addLimit : strings.okey.discardHint;
  else if (playing) status = limited ? t.addLimit : strings.okey.pickTile;
  else if (view.phase === "play" && view.turn !== null) status = format(strings.tables.playing, { name: seats.names[view.turn]! });
  else status = "";

  // Elin anlık değeri, açana dek "Aç" düğmesinin altında: ıstakadaki perlerin toplamı ("87 / 101"; katlamalıda sınır yükselir)
  // ya da çifte gidiliyorsa çift sayısı. Yetince düğme renklenir.
  const count = byPairs
    ? format(t.pairCount, { n: ready.pairs.length, need: view.need.pairs })
    : format(t.pointCount, { n: ready.points, need: view.need.points });
  // Istakada işaretlenen gruplar: sayacın saydıkları (çifte giderken çiftler), perlerin altında puanı.
  const marks = byPairs ? ready.pairs.map((tiles) => ({ tiles })) : ready.melds.map((tiles, i) => ({ tiles, label: String(ready.values[i]) }));
  const enough = byPairs ? ready.pairs.length >= view.need.pairs : ready.points >= view.need.points;
  /** "Aç"a dokunuş: açar; açılamıyorsa nedenini söyler. */
  const onOpen = () => {
    if (lay !== null) return act({ type: "lay", groups: lay });
    if (!enough) return say(byPairs ? format(t.needPairs, { n: view.need.pairs - ready.pairs.length }) : format(t.needPoints, { n: view.need.points - ready.points }));
    if (!playing) return say(drawing ? strings.okey.drawFirst : strings.okey.notYourTurn);
    say(view.must !== null ? format(t.useIt, { tile: tileName(view.must, view.okey) }) : t.keepLast);
  };
  const openButton =
    open === null ? (
      <button
        type="button"
        className={[s.small, y.open, lay !== null ? y.openNow : enough ? y.openReady : ""].join(" ")}
        aria-disabled={lay === null || undefined}
        onClick={onOpen}
      >
        <span>{t.openShort}</span>{" "}
        <span className={y.count} data-testid="counter">
          {count}
        </span>
      </button>
    ) : (
      lay !== null && (
        <button type="button" className={[s.small, y.open, y.openNow].join(" ")} onClick={() => act({ type: "lay", groups: lay })}>
          {t.lay}
        </button>
      )
    );

  // Alt satırda beş ve daha çok düğme (İşle, Geri al, Yere indir birlikte): sıkışır, "At" ekrandan taşmaz.
  const third = chainReady || canSwap !== null || canAdd !== null || swapAny !== null || (addable !== null && auto === null);
  const puttingBack = view.must !== null && playing && lay === null;
  const crowded = Number(third) + Number(puttingBack) + Number(canUndo) + Number(openButton !== false) >= 2;

  // Benim yerim (tepki düğmeleri, çevrimiçinde kalan süre): dikeyde destenin satırında, yatayda sağ sütunda.
  const slot = (
    <div className={y.slot} data-seat={view.me} aria-current={view.turn === view.me || undefined}>
      <ReactionSlot />
      {seats.timer?.seats.includes(view.me) && <Countdown deadline={seats.timer.deadline} className={y.timer!} />}
      {peek && <DiscardHistory discards={view.discards} okey={view.okey} names={seats.names} me={view.me} onClose={() => setPeek(false)} />}
    </div>
  );

  // Rakip plakaları ve deste sırası: dikeyde per alanının üstünde ve altında; yatayda sağ sütunda (per alanı büyük kalsın).
  const plate = (seat: number) => (
    <Plate view={view} seats={seats} seat={seat} score={view.scores[seat]}>
      <span className={y.state}>
        {view.opened[seat] && `${view.opened[seat] === "pairs" ? t.openedPairs : t.opened} · `}
        {format(t.tiles, { n: view.handCounts[seat]! })}
      </span>
    </Plate>
  );
  // Karşıdakinin iki yanında masanın üst köşeleri (taş takibi): solunda onun attığı, sağında sağımdakinin attığı.
  // Solumdakinin attığı deste sırasında ("Solun"), benimki "Buraya at"ta.
  const corner = (seat: number, className: string | undefined) => (
    <div className={[y.corner, className].join(" ")} role="group" aria-label={format(strings.tiles.discardOf, { name: seats.names[seat]! })}>
      <PeekButton tiles={view.discards[seat]!} okey={view.okey} name={seats.names[seat]!} onPeek={() => setPeek(true)}>
        <DiscardStack tiles={view.discards[seat]!} okey={view.okey} zone={`corner-${seat}`} />
      </PeekButton>
    </div>
  );
  const plates = (
    <div className={y.players}>
      {plate(leftSeat)}
      {corner(across, y.cornerAcross)}
      {plate(across)}
      {corner(right, y.cornerRight)}
      {plate(right)}
    </div>
  );
  const deck = (
    <div className={y.deck}>
      <button
        type="button"
        className={[ti.take, drawing && left !== null ? ti.callout : ""].join(" ")}
        disabled={!drawing || left === null}
        aria-label={
          leftTop === null
            ? t.leftEmpty
            : drawing && left !== null
              ? format(strings.okey.take, {
                  tile: tileName(left, view.okey),
                })
              : `${tileName(leftTop, view.okey)} ${t.left}`
        }
        onClick={() => act({ type: "draw", from: "left" })}
      >
        <DiscardStack tiles={view.discards[leftSeat]!} okey={view.okey} label={false} depth={false} zone={`corner-${leftSeat}`} />{" "}
        <span className={ti.caption}>{drawing && left !== null ? strings.okey.takeShort : t.left}</span>
      </button>
      <button
        type="button"
        data-anchor="deck"
        className={[ti.pile, drawing ? ti.callout : ""].join(" ")}
        disabled={!drawing}
        aria-label={format(strings.okey.pile, { n: view.pileCount })}
        onClick={() => act({ type: "draw", from: "pile" })}
      >
        <TileBack />
        <span className={ti.caption}>{format(strings.okey.pileCount, { n: view.pileCount })}</span>
      </button>
      <Indicator view={view} />
      {!landscape && slot}
      <div className={[ti.indicator, y.mine].join(" ")} data-drop="discard">
        <DiscardStack tiles={view.discards[view.me]!} okey={view.okey} zone={`corner-${view.me}`} />
        <span className={ti.caption}>{playing ? strings.okey.dropHere : t.mine}</span>
      </div>
    </div>
  );

  return (
    <>
      <div className={y.play}>
        {!landscape && plates}
        <div className={y.table} ref={tableBox}>
          <Melds helps={settings.infoTexts} view={view} names={seats.names} target={playing && open !== null && !chainPicked ? selected : null} chained={chainReady ? chains.map((c) => c.meld.id) : []} onTarget={onTarget} />
        </div>
        {!landscape && deck}
      </div>

      <div className={[s.status, landscape ? y.side : y.statusLine].join(" ")}>
        {landscape && plates}
        {landscape && deck}
        {landscape && slot}
        <p className={[s.statusText, canAct ? s.statusMine : ""].join(" ")} role="status">
          {status}
        </p>
      </div>

      <Rack
        turn={view.turn === view.me}
        slots={slots}
        cols={COLS}
        okey={view.okey}
        selected={selected === null ? [] : [selected]}
        fresh={view.drawn}
        marks={marks}
        onSelect={tapTile}
        onMove={(from, to) => {
          pick(null);
          setSlots(moveOnRack(slots, from, to, COLS));
        }}
        onDrop={drop}
      />

      <div className={[s.actions, y.actions, crowded ? y.crowded : ""].join(" ")}>
        <div className={y.tools}>
          <button type="button" className={s.small} onClick={() => arrange("melds")}>
            {strings.okey.arrangeMelds}
          </button>
          <button type="button" className={s.small} onClick={() => arrange("pairs")}>
            {strings.okey.arrangePairs}
          </button>
          {chainReady ? (
            <button type="button" className={s.small} onClick={() => runChain(chains[0]!)}>
              {t.add}
            </button>
          ) : canSwap !== null ? (
            <button type="button" className={s.small} onClick={() => swap(selected!, canSwap)}>
              {t.swap}
            </button>
          ) : canAdd !== null ? (
            <button type="button" className={s.small} onClick={() => add(selected!, canAdd.meld, canAdd.end)}>
              {t.add}
            </button>
          ) : swapAny !== null ? (
            <button type="button" className={s.small} onClick={() => swap(swapAny.tile, swapAny.meld)}>
              {t.swap}
            </button>
          ) : (
            addable !== null &&
            auto === null && (
              <button
                type="button"
                className={s.small}
                onClick={() => {
                  pick(null);
                  setAuto({ hand: view.hand.length });
                }}
              >
                {t.addAll}
              </button>
            )
          )}
          {puttingBack && (
            <button type="button" className={s.small} onClick={() => act({ type: "putBack" })}>
              {t.putBack}
            </button>
          )}
          {canUndo && (
            <button
              type="button"
              className={[s.small, y.undo].join(" ")}
              onClick={() => {
                pick(null);
                act({ type: "undo" });
              }}
            >
              {t.undo}
            </button>
          )}
        </div>
        <div className={y.go}>
          {openButton}
          {drawing ? (
            <button type="button" className={s.main} onClick={() => act({ type: "draw", from: "pile" })}>
              {strings.okey.drawButton}
            </button>
          ) : (
            <button
              type="button"
              className={[s.main, lastTile !== null ? s.finish : playing ? "" : s.idle].join(" ")}
              disabled={!playing}
              onClick={() => (lastTile !== null ? discard(lastTile) : selected === null ? say(strings.okey.pickTile) : discard(selected))}
            >
              {lastTile !== null ? strings.okey.finishHand : warned !== null && warned === selected ? t.discardAnyway : strings.okey.discard}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
