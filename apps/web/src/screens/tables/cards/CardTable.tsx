import { suitOf, type CardId, type Suit } from "@king/engine";
import { absolute, relative, winnerOf, type BaseView, type DoneTrick, type Play } from "@king/games";
import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { HeadSlot } from "../headSlot";
import { CardBack } from "../../../components/CardBack";
import { FanHand } from "../../../components/FanHand";
import { useFlightHints } from "../../../components/flight/Flights";
import type { FlightHints, Phantom } from "../../../components/flight/plan";
import { HistoryIcon } from "../../../components/icons";
import { RED_SUITS, SuitIcon } from "../../../components/SuitIcon";
import { sortForHand } from "../../../game/fan";
import { vibrate } from "../../../game/feedback";
import { suitOrderOf, timingFor, type Settings } from "../../../game/settings";
import { cardName, format, strings } from "../../../i18n";
import { motionScale } from "../../../game/motion";
import { useTableOnline } from "../guide";
import { useGame } from "../../../game/useGame";
import { useLandscape } from "../../../game/useLandscape";
import { useCardScale } from "../../../game/cardScale";
import { COLLECT, TrickArea } from "../../table/TrickArea";
import { Plate, placeOf } from "../Plate";
import { OpenStrip, OpenSuits } from "./OpenHand";
import s from "../Tables.module.css";
import type { SeatsInfo } from "../types";
import c from "./Cards.module.css";
import { ReactionSlot } from "../../reactions/ReactionSlot";

const t = strings.cards;

/** Ekrandaki yer: 0 alt (ben), 1 sağ, 2 üst, 3 sol. */
export function screenSeat(view: Pick<BaseView, "me" | "players">, seat: number): 0 | 1 | 2 | 3 {
  if (relative(view, seat) === 0) return 0;
  return ({ right: 1, top: 2, left: 3 } as const)[placeOf(view, seat)];
}

/** Tamamlanan el yerde kısa süre kalır (kim aldı görülsün); yeni kart gelince hemen gider. */
export function useHeldTrick(history: readonly DoneTrick[], trick: readonly Play[], hold: number): DoneTrick | null {
  const count = history.length;
  const [released, setReleased] = useState(count);
  useEffect(() => {
    if (count === 0) return;
    const id = setTimeout(() => setReleased(count), hold);
    return () => clearTimeout(id);
  }, [count, hold]);
  return count > 0 && released !== count && trick.length === 0 ? history[count - 1]! : null;
}

/** Kart neden oynanamıyor (renk, koz, büyütme). */
export function illegalText(hand: readonly CardId[], trick: readonly Play[], trump: Suit | null, card: CardId): string {
  const i = strings.illegal;
  const led = trick[0] && suitOf(trick[0].card);
  if (led === undefined) return i.noTrumpLead;
  if (hand.some((x) => suitOf(x) === led)) return suitOf(card) === led ? i.mustOvertake : i.followSuit;
  return suitOf(card) === trump ? i.mustOvertakeTrump : i.mustRuff;
}

/** Koz rozeti: "Koz ♥". Renk simgesi ekran okuyucuya adıyla okunur. */
export function TrumpBadge({ trump, label = t.trump, children }: { trump: Suit | null; label?: string; children?: ReactNode }) {
  if (trump === null) return null;
  return (
    <p className={c.trump} data-solid>
      <span className={c.trumpSuit} data-red={RED_SUITS.has(trump) || undefined}>
        <SuitIcon suit={trump} size={20} />
      </span>
      <span>
        {label}: {strings.suits[trump]}
        {children}
      </span>
    </p>
  );
}

export interface CardTableProps {
  readonly view: BaseView;
  readonly seats: SeatsInfo;
  readonly settings: Settings;
  readonly hand: readonly CardId[];
  readonly trick?: readonly Play[];
  readonly history?: readonly DoneTrick[];
  readonly trump?: Suit | null;
  /** Şu an oynanabilen kartlar; sıra kart atmada değilse boş. */
  readonly legal: readonly CardId[];
  /**
   * Yere açılan el (eşli Batak). Karşımdaysa ihaleci benim: `turn` iken `legal` o elin kartlarıdır ve oradan oynarım.
   * Yandaysa yalnız görünür; benimse kartlarım altta durur, eşim oynar.
   */
  readonly open?: { readonly seat: number; readonly cards: readonly CardId[]; readonly turn: boolean };
  readonly status: string;
  /** Kart seçiliyken durum satırı ("Gömmek için karta bir daha dokun"); verilmezse oynamak için. */
  readonly tapAgain?: string;
  /** Durum yazısı vurgulu mu (karar oyuncuda). */
  readonly mine: boolean;
  /** Eli başlatan (ihaleyi alan ya da ilk oynayan): plakasında çay bardağı durur. */
  readonly starter: number | null;
  /** Plakadaki ikinci satır ("3 el", "Geçti"). */
  plateLine(seat: number): string | null;
  /** Ortadaki karar paneli (ihale, koz seçimi); varken yerdeki kartlar görünmez. */
  readonly panel?: ReactNode;
  /** Sol alttaki rozet. */
  readonly badge?: ReactNode;
  /** Yerdeki kartlar yerine ortada gösterilecek (el almasız oyunlar: deste, yığın). */
  readonly center?: ReactNode;
  /** Durum satırının altında düğmeler (Kart çek, Pas). */
  readonly actions?: ReactNode;
  /** Çoklu seçimde seçili kartlar (bkz. FanHand `marked`). */
  readonly marked?: readonly CardId[];
  /** Oynanamaz karta dokununca söylenecek; verilmezse el kurallarından. */
  readonly illegal?: (card: CardId) => string;
  /** Oyuna özgü uçuş ipuçları; önce bunlara bakılır (components/flight). */
  readonly flights?: FlightHints;
  /** Elime dağıtım dışında gelen kart nereden gelir (ör. "deck"); verilmezse uçmaz. */
  readonly handFrom?: string;
  onPlay(card: CardId): void;
  say(text: string): void;
}

const NONE: readonly never[] = [];
/** "Geri al" süresi (ms): kart bu kadar bekler. */
const UNDO_MS = 1500;

/** Rakibin kapalı eli: kutusunun altında küçük yelpaze (en çok 7 kart; sayı kutuda yazar). */
function BackFan({ seat, count }: { seat: number; count: number }) {
  const shown = Math.min(count, 7);
  return (
    <span className={c.backs} data-anchor={`hand-${seat}`} aria-hidden="true">
      {Array.from({ length: shown }, (_, i) => (
        <CardBack key={i} className={c.backCard} style={{ transform: `rotate(${(i - (shown - 1) / 2) * 7}deg)` }} />
      ))}
    </span>
  );
}

/** Kart oyunlarının masası: çevrede oyuncular, ortada yerdeki kartlar ya da karar paneli, altta yelpaze el. */
export function CardTable({
  view,
  seats,
  settings,
  hand,
  trick = NONE,
  history = NONE,
  trump = null,
  legal,
  open,
  status,
  tapAgain,
  mine,
  starter,
  plateLine,
  panel,
  badge,
  center,
  actions,
  marked,
  illegal,
  flights,
  handFrom,
  onPlay,
  say,
}: CardTableProps) {
  // Oynanamaz kartı soluklaştırmak bir eğitici destek: kapalıyken bütün kartlar aynı görünür.
  // İlk iki maçta (yol gösterme) de açık.
  const dimIllegal = useGame((st) => st.training.supports.dimIllegal);
  // Eğitici mod → "Geri al" açıksa kart hemen gitmez: kısa süre "Geri al" düğmesi çıkar (yanlış dokunuşa çare).
  const online = useTableOnline();
  const undoOn = useGame((st) => st.training.supports.undo) && !online;
  const [pending, setPending] = useState<CardId | null>(null);
  const onPlayRef = useRef(onPlay);
  useEffect(() => {
    onPlayRef.current = onPlay;
  });
  useEffect(() => {
    if (pending === null) return;
    const id = setTimeout(() => {
      setPending(null);
      onPlayRef.current(pending);
    }, UNDO_MS);
    return () => clearTimeout(id);
  }, [pending]);
  // Koz/renk rozeti üst çubuğun ortasında (ModuleTable'ın yeri varsa).
  const head = useContext(HeadSlot);
  const held = useHeldTrick(history, trick, timingFor(settings).trickHold);
  const [peek, setPeek] = useState(false);
  const [chosen, setChosen] = useState(false);
  const onChoose = useCallback((card: CardId | null) => setChosen(card !== null), []);
  const cards = useMemo(() => sortForHand(hand, suitOrderOf(settings.suitOrder), settings.rankOrder), [hand, settings.suitOrder, settings.rankOrder]);
  const openCards = useMemo(() => sortForHand(open?.cards ?? NONE, suitOrderOf(settings.suitOrder), settings.rankOrder), [open?.cards, settings.suitOrder, settings.rankOrder]);
  const openTop = open !== undefined && open.cards.length > 0 && placeOf(view, open.seat) === "top" && open.seat !== view.me;
  /** Sıra karşımdaki açık elde: kartı oradan seçerim. */
  const fromOpen = openTop && open.turn;
  const ready = !held && pending === null;
  const last = history.at(-1) ?? null;
  const looking = peek && last !== null;
  const shown = looking ? last : held;
  const plays = (shown?.plays ?? trick).map((p) => ({
    seat: screenSeat(view, p.seat),
    card: p.card,
  }));
  const names = [0, 1, 2, 3].map((at) => seats.names[seats.names.findIndex((_, seat) => seat < view.players && screenSeat(view, seat) === at)] ?? "");
  const opponents = Array.from({ length: view.players - 1 }, (_, i) => absolute(view, i + 1));
  const handCounts = (view as { readonly handCounts?: readonly number[] }).handCounts;
  const landscape = useLandscape();
  // Plakalar küçük: dikeyde iki satır, yan dönük telefonda tek satır (orta alan geniş kalsın).
  // Bilgisayarda (ölçek > 1) kartlar büyük, plakalar olağan boyda.
  const k = useCardScale();
  const plateSize = !landscape ? "compact" : k === 1 ? "line" : undefined;

  // Kart nereden geldi, nereye gitti: rakibin attığı onun kutusundan gelir, toplanan el
  // kazananın kutusuna kapanarak gider, dağıtımda kartlar ortadan kapalı gelir.
  const lastEvent = view.events.at(-1);
  const dealing = lastEvent?.type === "deal";
  const dealt: Phantom[] = dealing
    ? opponents.map((seat) => ({
        id: `deal-${lastEvent.id}-${seat}`,
        from: "center",
        to: `seat-${seat}`,
        kind: "card",
        count: 3,
      }))
    : [];
  useFlightHints({
    fresh: dealing,
    origin(key) {
      const own = flights?.origin?.(key);
      if (own) return own;
      if (!key.startsWith("c:")) return null;
      const card = key.slice(2) as CardId;
      if (hand.includes(card)) return dealing ? { anchor: "center", faceDown: true } : handFrom ? { anchor: handFrom, faceDown: true } : null;
      const event = view.events.findLast((e) => e.value === card);
      return event && event.seat !== view.me ? { anchor: `seat-${event.seat}` } : null;
    },
    dest(key) {
      const own = flights?.dest?.(key);
      if (own) return own;
      const card = key.slice(2);
      const done = history.at(-1);
      return done?.plays.some((p) => p.card === card) ? { anchor: `seat-${winnerOf(done.plays, trump)}`, faceDown: true } : null;
    },
    extra: [...(flights?.extra ?? []), ...dealt],
  });

  useEffect(() => {
    if (!peek) return;
    const id = setTimeout(() => setPeek(false), 4500);
    return () => clearTimeout(id);
  }, [peek]);

  const play = (card: CardId) => {
    setPeek(false);
    if (undoOn) setPending(card);
    else onPlay(card);
  };
  /** `why`: öbür elin sırası; verilmezse kart kuralı. */
  const refuse = (card: CardId, from: readonly CardId[], why?: string) => {
    if (settings.vibration) vibrate(30);
    // Yerdeki el toplanırken ya da "Geri al" beklerken neden aranmaz: kart az sonra oynanabilir.
    if (held || pending !== null) return;
    const partnerPlays = open?.seat === view.me;
    if (why === undefined && !mine && !partnerPlays) say(strings.illegal.notYourTurn);
    else if (why === undefined && panel) say(status);
    else say(why ?? (illegal ? illegal(card) : illegalText(from, trick, trump, card)));
  };

  return (
    <>
      <div className={c.middle} data-anchor="center" data-center={(center && !panel) || undefined} data-portrait={!landscape || undefined} data-open={openTop || undefined}>
        {badge && (head ? createPortal(<span className={c.headBadge}>{badge}</span>, head) : badge)}
        {opponents.map((seat) => (
          <div key={seat} className={[c.seat, c[placeOf(view, seat)]].join(" ")}>
            <Plate view={view} seats={seats} seat={seat} score={view.scores[seat]} size={plateSize} yours={fromOpen && seat === open.seat} starter={seat === starter}>
              <span className={c.line}>{plateLine(seat)}</span>
            </Plate>
            {open?.seat === seat
              ? !openTop && openCards.length > 0 && <OpenSuits seat={seat} name={seats.names[seat]!} cards={openCards} />
              : handCounts && handCounts[seat]! > 0 && <BackFan seat={seat} count={handCounts[seat]!} />}
          </div>
        ))}
        {openTop && (
          <OpenStrip
            seat={open.seat}
            name={seats.names[open.seat]!}
            cards={openCards}
            legal={fromOpen && ready ? legal : NONE}
            active={fromOpen && legal.length > 0 && ready}
            dimIllegal={dimIllegal}
            playStyle={settings.playStyle}
            onChoose={onChoose}
            onPlay={play}
            onIllegal={(card) => refuse(card, open.cards, legal.length > 0 && !fromOpen ? t.ownTurn : undefined)}
          />
        )}
        {panel ? (
          <div className={c.panel}>{panel}</div>
        ) : center ? (
          <div className={c.center}>{center}</div>
        ) : (
          <TrickArea
            plays={plays}
            names={names}
            collectTo={held !== null && !looking ? screenSeat(view, winnerOf(held.plays, trump)) : null}
            collectDelay={Math.max(0, timingFor(settings).trickHold - COLLECT * motionScale(settings))}
            flying
          />
        )}
        {last !== null && !panel && !center && (
          <button type="button" className={c.peek} aria-label={t.lastTrick} title={t.lastTrick} aria-pressed={looking} onClick={() => setPeek(!peek)}>
            {looking && <span className={c.peekText}>{format(t.lastTrickTaker, { name: seats.names[winnerOf(last.plays, trump)] ?? "" })}</span>}
            <span className={c.peekIcon} aria-hidden="true">
              <HistoryIcon size={18} />
            </span>
          </button>
        )}
      </div>
      <div className={[s.status, c.meRow].join(" ")} data-single={(!landscape && cards.length <= 7) || undefined} data-actions={actions ? true : undefined}>
        <Plate view={view} seats={seats} seat={view.me} score={view.scores[view.me]} size={plateSize} yours={open?.seat !== view.me} starter={view.me === starter}>
          <span className={c.line}>{plateLine(view.me)}</span>
        </Plate>
        <ReactionSlot />
        <p className={[s.statusText, mine ? s.statusMine : ""].join(" ")} role="status">
          {chosen && legal.length > 0 ? (settings.playStyle === "drag" && !fromOpen ? strings.table.dragHint : (tapAgain ?? strings.table.tapAgainHint)) : status}
        </p>
      </div>
      {pending !== null ? (
        <div className={s.actions}>
          <button type="button" className={s.special} onClick={() => setPending(null)}>
            {format(strings.table.undoCard, { card: cardName(pending) })}
          </button>
        </div>
      ) : (
        actions && <div className={s.actions}>{actions}</div>
      )}
      <div className={c.hand}>
        <FanHand
          cards={cards}
          legal={ready && !fromOpen ? legal : NONE}
          active={legal.length > 0 && ready && !fromOpen}
          dimIllegal={dimIllegal}
          playStyle={settings.playStyle}
          {...(marked ? { marked } : {})}
          onChoose={onChoose}
          onPlay={play}
          onIllegal={(card) => refuse(card, hand, fromOpen ? t.openTurn : undefined)}
        />
      </div>
    </>
  );
}
