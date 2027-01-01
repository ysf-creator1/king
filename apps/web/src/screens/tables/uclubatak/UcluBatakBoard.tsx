import { SUITS, rankOf, suitOf, type CardId, type Suit } from "@king/engine";
import { DIP_SIZE, UCLU_BATAK_HAND, UCLU_BATAK_PASS, ucluBatakLowest, ucluBatakPlayable, type UcluBatakMove, type UcluBatakView } from "@king/games";
import { useEffect, useState, type CSSProperties } from "react";
import { CardBack } from "../../../components/CardBack";
import type { FlightHints, Phantom } from "../../../components/flight/plan";
import { PlayingCard } from "../../../components/PlayingCard";
import { motionScale } from "../../../game/motion";
import { cardName, format, strings } from "../../../i18n";
import { CardTable, TrumpBadge } from "../cards/CardTable";
import { ChoiceBox, NumberStepper, SuitChoices } from "../cards/Choices";
import c from "../cards/Cards.module.css";
import s from "../Tables.module.css";
import type { BoardProps } from "../types";
import u from "./UcluBatak.module.css";

const t = strings.ucluBatak;
const b = strings.batak;

type Act = (move: UcluBatakMove) => void;

function Auction({ view, act }: { view: UcluBatakView; act: Act }) {
  const lowest = ucluBatakLowest(view);
  const [chosen, setChosen] = useState<number | null>(null);
  if (lowest === null) return null;
  const value = Math.max(lowest, chosen ?? lowest);
  return (
    <ChoiceBox title={b.auction}>
      <NumberStepper label={b.auction} min={lowest} max={UCLU_BATAK_HAND} value={value} onChange={setChosen} />
      <div className={c.buttons}>
        <button type="button" className={s.small} onClick={() => act({ type: "bid", bid: UCLU_BATAK_PASS })}>
          {b.pass}
        </button>
        <button type="button" className={s.main} onClick={() => act({ type: "bid", bid: value })}>
          {format(b.say, { n: value })}
        </button>
      </div>
    </ChoiceBox>
  );
}

function TrumpChoice({ view, act }: { view: UcluBatakView; act: Act }) {
  const count = (suit: Suit) => view.hand.filter((card) => suitOf(card) === suit).length;
  const [suit, setSuit] = useState<Suit>(() => SUITS.reduce((x, y) => (count(y) > count(x) ? y : x)));
  return (
    <ChoiceBox title={b.chooseTrump}>
      <SuitChoices label={b.chooseTrump} hand={view.hand} value={suit} onChange={setSuit} />
      <div className={c.buttons}>
        <button type="button" className={s.main} onClick={() => act({ type: "trump", suit })}>
          {format(b.trumpIs, { suit: strings.suits[suit] })}
        </button>
      </div>
    </ChoiceBox>
  );
}

/** Yerden ne geldi: "Yerden 2 koz, 1 as geldi". */
function dipNews(dip: readonly CardId[], trump: Suit | null): string {
  const trumps = dip.filter((card) => suitOf(card) === trump).length;
  const aces = dip.filter((card) => rankOf(card) === 14 && suitOf(card) !== trump).length;
  return format(trumps > 0 ? (aces > 0 ? t.dipBoth : t.dipTrumps) : aces > 0 ? t.dipAces : t.dipNone, { trumps, aces });
}

/** Dibin açılışı: dört kart sırayla döner, koz ve aslar parlar. */
function DipOpening({ view }: { view: UcluBatakView }) {
  return (
    <div className={u.dip} data-solid>
      <div className={u.cards} role="group" aria-label={format(t.dipLabel, { cards: view.dip.map(cardName).join(", ") })}>
        {view.dip.map((card, i) => (
          <span key={card} className={u.slot} data-lucky={suitOf(card) === view.trump || rankOf(card) === 14 || undefined} style={{ "--at": `calc(${i * 130}ms * var(--motion, 2))` } as CSSProperties}>
            <CardBack className={u.back!} />
            <PlayingCard card={card} className={u.face!} fly={`c:${card}`} />
          </span>
        ))}
      </div>
      <p className={u.news}>{dipNews(view.dip, view.trump)}</p>
    </div>
  );
}

/** Dip ortadan ihaleciye gelir, gömülenler ortaya kapalı iner. */
function flightsOf(view: UcluBatakView): FlightHints {
  const last = view.events.at(-1);
  const other = last !== undefined && last.seat !== view.me;
  const extra: Phantom[] = [];
  // Başkası: hepsi kapalı gider gelir, kartları yalnız ihaleci görür.
  if (last?.type === "bury" && other) extra.push({ id: `bury-${last.id}`, from: `seat-${last.seat}`, to: "center", kind: "card", count: DIP_SIZE });
  if (other && last.type === (view.rules.open ? "take" : "bury")) extra.push({ id: `dip-${last.id}`, from: "center", to: `seat-${last.seat}`, kind: "card", count: DIP_SIZE, delay: view.rules.open ? 0 : 260 });
  return {
    dest(key) {
      const card = key.slice(2) as CardId;
      return view.buried.includes(card) ? { anchor: "center", faceDown: true } : null;
    },
    extra,
  };
}

/** Açılan dört kartın masada durma süresi (hareket katıyla çarpılır). */
const OPENING_MS = 1350;

/**
 * Olağan oyunda ihaleci kartlarını indirince yerdeki dört kart önce ortada yalnız ona açılır, sonra eline gelir.
 * Motorda kartlar çoktan ihalecinin elindedir; bu yalnız gösterimdir.
 */
function useDipOpening(view: UcluBatakView, scale: number): boolean {
  const [seen, setSeen] = useState<number | null>(null);
  const opening = scale > 0 && view.dip.length > 0 && view.phase === "play" && !view.rules.open && view.events.at(-1)?.type === "bury" && seen !== view.round;
  const { round } = view;
  useEffect(() => {
    if (!opening) return;
    const id = setTimeout(() => setSeen(round), OPENING_MS * scale);
    return () => clearTimeout(id);
  }, [opening, round, scale]);
  return opening;
}

/** Gömmeli Batak masası: ihale, koz, dört kart indirme, yerdekilerin açılışı, sonra 16 el. */
export function UcluBatakBoard({ view, seats, canAct, act, settings, say }: BoardProps<UcluBatakView, UcluBatakMove>) {
  const { step } = view;
  const opening = useDipOpening(view, motionScale(settings));
  // Açılış bitene dek yerden gelenler elde görünmez: ortadan ele uçarlar.
  const hand = opening ? view.hand.filter((card) => !view.dip.includes(card)) : view.hand;
  const plateLine = (seat: number): string | null => {
    const bid = view.bids[seat]!;
    if (step === "bid") return bid === null ? null : bid === UCLU_BATAK_PASS ? b.passed : format(b.said, { n: bid });
    return seat === view.declarer ? format(b.tricksOf, { n: view.tricks[seat]!, of: view.contract! }) : format(b.tricks, { n: view.tricks[seat]! });
  };

  const name = view.turn === null ? "" : seats.names[view.turn]!;
  let status = "";
  if (opening) status = dipNews(view.dip, view.trump);
  else if (canAct)
    status = { bid: b.yourBid, trump: b.yourTrump, take: dipNews(view.dip, view.trump), bury: t.yourBury, play: view.trick.length === 0 ? b.lead : strings.table.yourTurn }[step];
  else if (view.phase === "play" && view.turn !== null) status = format({ bid: b.bidding, trump: b.choosing, take: t.taking, bury: t.burying, play: strings.tables.playing }[step], { name });

  // Gömme: kartlar tek dokunuşla seçilip bırakılır, "Göm" dördünü birden gömer.
  const burying = canAct && step === "bury";
  const [marked, setMarked] = useState<readonly CardId[]>([]);
  const chosen = burying ? marked.filter((card) => view.hand.includes(card)) : [];
  const play = (card: CardId) => {
    if (!burying) act({ type: "play", card });
    else setMarked(chosen.includes(card) ? chosen.filter((x) => x !== card) : chosen.length < DIP_SIZE ? [...chosen, card] : chosen);
  };

  let center;
  if (view.phase === "play" && ((step === "take" && view.dip.length > 0) || opening)) center = <DipOpening view={view} />;
  else if (view.phase === "play" && step !== "play" && view.dipOnTable)
    center = (
      <div className={c.kitty} data-solid role="img" aria-label={format(t.kitty, { n: DIP_SIZE })}>
        {Array.from({ length: DIP_SIZE }, (_, i) => (
          <CardBack key={i} />
        ))}
      </div>
    );

  let actions;
  if (canAct && step === "take")
    actions = (
      <button type="button" className={s.main} onClick={() => act({ type: "take" })}>
        {t.take}
      </button>
    );
  else if (burying)
    actions = (
      <button
        type="button"
        className={s.main}
        disabled={chosen.length !== DIP_SIZE}
        onClick={() => {
          setMarked([]);
          act({ type: "bury", cards: chosen });
        }}
      >
        {chosen.length === 0 ? t.buryPick : format(t.bury, { n: chosen.length, of: DIP_SIZE })}
      </button>
    );

  const panel = !canAct ? undefined : step === "bid" ? <Auction key={view.round} view={view} act={act} /> : step === "trump" ? <TrumpChoice view={view} act={act} /> : undefined;
  return (
    <CardTable
      view={view}
      seats={seats}
      settings={settings}
      hand={hand}
      trick={view.trick}
      history={view.history}
      trump={view.trump}
      legal={canAct && !opening ? ucluBatakPlayable(view) : []}
      status={status}
      {...(burying ? { marked: chosen } : {})}
      actions={actions}
      mine={canAct}
      starter={view.declarer ?? (view.dealer + 1) % view.players}
      plateLine={plateLine}
      panel={panel}
      badge={<TrumpBadge trump={view.trump} />}
      {...(center ? { center } : {})}
      flights={flightsOf(view)}
      {...(step === "play" ? {} : { illegal: () => strings.okey.notYourTurn })}
      onPlay={play}
      say={say}
    />
  );
}

/** El bitince: dipten ne çıkmıştı, ihaleci ne gömmüştü. */
export function UcluBatakReveal({ view, names }: { view: UcluBatakView; names: readonly string[] }) {
  if (view.phase === "play" || view.declarer === null) return null;
  const buried = view.declarer === view.me ? t.revealBuriedMe : format(t.revealBuried, { name: names[view.declarer]! });
  return (
    <ul className={c.revealList}>
      {([
        [t.revealDip, view.dip],
        [buried, view.buried],
      ] as const).map(([label, cards]) => (
        <li key={label} className={c.revealRow} aria-label={`${label}: ${cards.map(cardName).join(", ")}`}>
          <span className={c.revealName} aria-hidden="true">
            {label}
          </span>
          {cards.map((card) => (
            <PlayingCard key={card} card={card} small />
          ))}
        </li>
      ))}
    </ul>
  );
}
