import { CardBack } from "../../components/CardBack";
import type { CharacterId } from "../../bots/characters";
import { characterByName } from "../../bots/characterNames";
import { useCharacterPlate } from "../characters/CharacterCard";
import type { SeatRating } from "@king/protocol";
import { useRatedPlate } from "../rating/Rating";
import { Scoreboard, ranked } from "../tables/Scoreboard";
import { TurnButton } from "../../components/TurnButton";
import { ExitButton } from "../../components/ExitButton";
import { PauseButton, PauseVeil, type PauseControl } from "../../components/Pause";
import { RestBanner } from "../../components/RestBanner";
import { FlightHintsOf, FlightProvider } from "../../components/flight/Flights";
import type { FlightHints } from "../../components/flight/plan";
import { infer, voidFacts } from "@king/ai";
import { handUnits, legalCardsFromView, unitsTaken, viewFor, type CardId, type ContractKind, type PlayerView, type Seat, type Suit } from "@king/engine";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ContractIcon } from "../../components/ContractIcon";
import { FanHand } from "../../components/FanHand";
import { BulbIcon, GridIcon, MenuIcon } from "../../components/icons";
import { adviceKey } from "../../game/coach";
import { illegalReason } from "../../game/illegal";
import { remainingText } from "../../game/tracking";
import { TRAINING_OFF, liveSuggestions, matchingLevel, trainingActive, type TrainingSettings } from "../../game/training";
import { sortForHand } from "../../game/fan";
import { HUMAN_SEAT } from "../../game/session";
import { redealOffered, type CurrentAdvice, type HeldTrick, type MoveFeedback, type ScoreFlash } from "../../game/store";
import type { CoachMove } from "../../game/coach";
import type { Settings } from "../../game/settings";
import { vibrate } from "../../game/feedback";
import { motionScale } from "../../game/motion";
import { announceFor, suitOrderOf, timingFor } from "../../game/settings";
import { useGame, useGameStore } from "../../game/useGame";
import { contractName, format, formatScore, strings } from "../../i18n";
import { TeaGlass } from "../../components/TeaGlass";
import { ContractAnnounce } from "./ContractAnnounce";
import { ContractPanel } from "./ContractPanel";
import { GameShare } from "./GameShare";
import { HandSummary } from "./HandSummary";
import { HandsTable } from "./HandsTable";
import { feedbackStore } from "../../feedback/store";
import { TableMenu } from "./TableMenu";
import { COLLECT, TrickArea } from "./TrickArea";
import { AnalysisSheet, CoachBalloon, MoveFeedbackToast, TrackerSheet, VoidBadge, WhySheet } from "./CoachViews";
import cs from "./Coach.module.css";
import { MailButton } from "../online/Presence";
import { VoiceButton } from "../online/VoiceButton";
import s from "./Table.module.css";
import { rotateSeat, unrotateSeat, type ReactionId } from "@king/protocol";
import { kingMoment } from "../../reactions/moments";
import { Reactions } from "../reactions/Reactions";

const t = strings.table;

/** Ekrandaki yer: 1. koltuk sağda, 2. üstte, 3. solda (KURALLAR §9: ccw yönünde sıradaki sağdaki). */
const PLATE_CLASS: Record<Exclude<Seat, 0>, string> = {
  1: s.plateRight!,
  2: s.plateTop!,
  3: s.plateLeft!,
};

function Flash({ flash, seat }: { flash: ScoreFlash | null; seat: Seat }) {
  const delta = flash?.deltas[seat] ?? 0;
  if (!flash || delta === 0) return null;
  return (
    <span key={flash.id} className={[s.flash, delta < 0 ? s.neg : s.pos].join(" ")} aria-hidden="true">
      {formatScore(delta)}
    </span>
  );
}

const SEATS = [0, 1, 2, 3] as const;

/** Puan: el sürerken o ana kadar alınanlar da eklenir (toplam el bitince güncellenir). */
function liveTotal(view: PlayerView, seat: Seat): number {
  return view.totals[seat] + (view.phase === "play" ? view.handScores[seat] : 0);
}

/** Alınan / en çok: kozda yeşil (el), cezalarda kırmızı (cezalı kart ya da el). Kontrat yokken yok. */
function Taken({ view, seat }: { view: PlayerView; seat: Seat }) {
  const kind = view.contract;
  if (kind === null) return null;
  const n = unitsTaken(kind, view.trickHistory)[seat];
  const max = handUnits(kind);
  return (
    <span className={[s.plateTaken, kind === "koz" ? s.takenGood : s.takenBad].join(" ")} aria-label={format(t.taken, { n, max })}>
      {n}/{max}
    </span>
  );
}

function OpponentPlate({
  view,
  seat,
  name,
  flash,
  voids,
  note,
  timer,
  character,
  rating,
}: {
  view: PlayerView;
  seat: Exclude<Seat, 0>;
  name: string;
  character: CharacterId | null;
  rating: SeatRating | null;
  flash: ScoreFlash | null;
  voids: readonly Suit[] | null;
  /** Çevrimiçi: bağlantı durumu ("Bağlantı koptu", "Yapay zekâ oynuyor"). */
  note?: string | null;
  timer?: ReactNode;
}) {
  const turn = view.turn === seat && view.phase === "play";
  const choosing = view.phase === "select" && view.selector === seat;
  const card = useCharacterPlate(character);
  const rated = useRatedPlate(name, "king", rating);
  return (
    <div className={[s.plate, PLATE_CLASS[seat], turn || choosing ? s.active : ""].join(" ")} data-seat={seat} {...card.props} {...rated.props}>
      <span className={s.avatar} aria-hidden="true">
        {name.charAt(0)}
      </span>
      <span className={s.plateText}>
        <span className={s.plateName}>{name}</span>
        <span className={s.plateScore}>
          <span>{formatScore(liveTotal(view, seat))}</span>
          {seat === 2 && view.contract !== null && <span aria-hidden="true">·</span>}
          <Taken view={view} seat={seat} />
        </span>
        {voids && <VoidBadge suits={voids} name={name} />}
        {note && <span className={s.plateNote}>{note}</span>}
      </span>
      {timer}
      {view.selector === seat && <TeaGlass />}
      <Flash flash={flash} seat={seat} />
      {rated.badge}
      {card.sheet}
    </div>
  );
}

/** Masadaki eylemler. */
export interface TableActions {
  playCard(card: CardId): void;
  selectContract(contract: ContractKind, trump: Suit | null): void;
  requestRedeal(): void;
  declineRedeal(): void;
  nextHand(): void;
  /** Oyun sonunda "Yeni oyun" (yoksa düğme görünmez). */
  readonly newGame?: () => void;
  /** Oyun sonunda "Ana menü". */
  toMenu(): void;
}

/** Eğitici mod (yalnız bilgisayara karşı oyunda; çevrimiçi masada yok). */
export interface TableCoach {
  readonly training: TrainingSettings;
  readonly advice: CurrentAdvice | null;
  readonly coachLog: readonly CoachMove[];
  readonly moveFeedback: MoveFeedback | null;
  readonly canUndo: boolean;
  undoMove(): void;
  updateTraining(next: TrainingSettings): void;
}

/** Çevrimiçi masaya özgü bilgiler. */
export interface TableOnline {
  /** Koltuğun bağlantı notu (göreli koltuk). */
  seatNote(seat: Seat): string | null;
  /** Güç puanı: plakada unvan rozeti. */
  rating(seat: Seat): SeatRating | null;
  /** Karar süresi: kimin için ve ne zaman dolar (yerel saat, ms). */
  readonly timer: {
    readonly seats: readonly Seat[];
    readonly deadline: number;
  } | null;
  /** Yerde kart yokken gösterilecek bekleme notu (örn. yeniden dağıtım kararı). */
  readonly waitNote: string | null;
  /** El özetinde "hazır" dedikten sonra bekleme metni. */
  readonly summaryWaiting: string | null;
  /** Oyun sonu penceresinde "bir maç daha" paneli (kendi düğmeleriyle). */
  readonly rematch?: ReactNode;
}

/** Masada tepkiler (koltuklar mutlak: çevrimiçinde her istemci aynı bot tepkisini görsün). Yoksa bilgisayara karşı: ben 0, öbürleri bot. */
export interface KingReactions {
  readonly mySeat: Seat;
  /** Mutlak koltuk sırasıyla adlar. */
  readonly names: readonly string[];
  readonly bots: readonly number[];
  readonly incoming: { readonly id: number; readonly seat: number; readonly r: ReactionId } | null;
  send(r: ReactionId): void;
}

const LOCAL_BOTS = [1, 2, 3] as const;

export interface TableViewProps {
  /** Oyuncunun görüşü; oyuncu her zaman 0. koltukta (ekranın altı). */
  readonly view: PlayerView;
  readonly names: readonly string[];
  readonly heldTrick: HeldTrick | null;
  readonly flash: ScoreFlash | null;
  readonly settings: Settings;
  /** Kart oynama sırası oyuncuda mı. */
  readonly myTurn: boolean;
  /** Kontrat seçme sırası oyuncuda mı. */
  readonly selecting: boolean;
  readonly offerRedeal: boolean;
  readonly createdAt: number;
  readonly actions: TableActions;
  readonly coach: TableCoach | null;
  readonly online?: TableOnline;
  readonly reactions?: KingReactions;
  /** Masanın üstünde şerit ("Masaya dön"). */
  readonly banner?: ReactNode;
  /** Ara verme düğmesi ve durdurulmuş oyun; yoksa düğme çıkmaz. */
  readonly pause?: PauseControl | undefined;
  /** Koltuk sırasıyla (`names` gibi) bilgisayar karakterleri: plakaya dokununca karakter kartı. */
  readonly characters?: readonly (CharacterId | null)[];
  renderMenu(close: () => void): ReactNode;
}

/** Kalan süre (saniye), her saniye yenilenir. */
export function Countdown({ deadline, className }: { deadline: number; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [deadline]);
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  return (
    <span className={[s.timer, left <= 5 ? s.timerLow : "", className ?? ""].join(" ")} role="timer" aria-label={format(t.secondsLeft, { n: left })}>
      {left}
    </span>
  );
}

/** Oyun masası (MasaV2, görseller 03–06): bilgisayara karşı oyun. */
export function Table() {
  const store = useGameStore();
  const session = useGame((st) => st.session);
  const heldTrick = useGame((st) => st.heldTrick);
  const flash = useGame((st) => st.flash);
  const redealDeclined = useGame((st) => st.redealDeclined);
  const settings = useGame((st) => st.settings);
  const training = useGame((st) => st.training);
  const advice = useGame((st) => st.advice);
  const coachLog = useGame((st) => st.coachLog);
  const moveFeedback = useGame((st) => st.moveFeedback);
  const canUndo = useGame((st) => st.undo !== null);
  const pausedAt = useGame((st) => st.pausedAt);
  const autoplay = useGame((st) => st.autoplay);
  const view = useMemo(() => (session ? viewFor(session.state, HUMAN_SEAT) : null), [session]);
  if (!session || !view) return null;

  const actions = store.getState();
  return (
    <TableView
      view={view}
      names={session.seats.map((seat) => seat.name)}
      characters={session.seats.map((seat) => (seat.kind === "bot" ? (characterByName(seat.name)?.id ?? null) : null))}
      heldTrick={heldTrick}
      flash={flash}
      settings={settings}
      myTurn={pausedAt === null && view.phase === "play" && view.turn === HUMAN_SEAT && heldTrick === null}
      selecting={!autoplay && view.phase === "select" && view.selector === HUMAN_SEAT && !heldTrick}
      offerRedeal={!autoplay && !heldTrick && redealOffered(session, redealDeclined)}
      createdAt={session.createdAt}
      actions={{
        playCard: actions.playCard,
        selectContract: actions.selectContract,
        requestRedeal: actions.requestRedeal,
        declineRedeal: actions.declineRedeal,
        nextHand: actions.nextHand,
        newGame: () => actions.goTo("newGame"),
        toMenu: actions.leaveTable,
      }}
      coach={{
        training,
        advice,
        coachLog,
        moveFeedback,
        canUndo,
        undoMove: actions.undoMove,
        updateTraining: actions.updateTraining,
      }}
      banner={autoplay && <RestBanner text={strings.pause.resting} onBack={actions.takeOver} />}
      pause={
        view.phase === "gameOver"
          ? undefined
          : { stopped: pausedAt === null ? null : { by: null, since: pausedAt, skipAt: Infinity }, canStop: true, pause: actions.pauseGame, resume: actions.unpause }
      }
      renderMenu={(close) => (
        <TableMenu
          onClose={close}
          onTraining={() => {
            close();
            actions.openTraining();
          }}
          onSettings={() => {
            close();
            actions.openSettings("king");
          }}
          onFeedback={() => {
            close();
            feedbackStore.getState().show({ page: "write", kind: "bug", where: "king", atTable: true });
          }}
          onLeave={() => {
            close();
            actions.leaveTable();
          }}
          onAbandon={() => {
            close();
            actions.abandonGame();
          }}
        />
      )}
    />
  );
}

/** Masanın görünümü: görüş ve eylemlerle çalışır (bilgisayara karşı ve çevrimiçi ortak). */
export function TableView({
  view,
  names,
  heldTrick,
  flash,
  settings,
  myTurn,
  selecting,
  offerRedeal,
  createdAt,
  actions,
  coach,
  online,
  reactions,
  banner,
  pause,
  characters,
  renderMenu,
}: TableViewProps) {
  const mine = useRatedPlate(names[HUMAN_SEAT]!, "king", online?.rating(HUMAN_SEAT));
  const training = coach?.training ?? TRAINING_OFF;
  const currentAdvice = coach?.advice ?? null;
  const coachLog = coach?.coachLog ?? [];
  const moveFeedback = coach?.moveFeedback ?? null;
  const canUndo = coach?.canUndo ?? false;
  const [menuOpen, setMenuOpen] = useState(false);
  /** Sorunca modunda öneri istenen an; "Kendim seçeyim" ile kapatılan an. */
  const [askedKey, setAskedKey] = useState<string | null>(null);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const [panel, setPanel] = useState<"why" | "tracker" | "analysis" | "share" | null>(null);
  /** Süresi dolan hamle değerlendirmesi; el analizinin kapatıldığı el. */
  const [feedbackExpired, setFeedbackExpired] = useState<number | null>(null);
  const [analysisClosedFor, setAnalysisClosedFor] = useState<number | null>(null);
  const [hint, setHint] = useState<{ id: number; text: string } | null>(null);
  const [showRule, setShowRule] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const chipRef = useRef<HTMLButtonElement>(null);
  /** Kontrat duyurusu gösterilen el; seçim sırasında (kontrat yokken) sıfırlanır. */
  const [announcedHand, setAnnouncedHand] = useState<number | null>(null);
  if (view.contract === null && announcedHand !== null) setAnnouncedHand(null);

  useEffect(() => {
    if (hint === null) return;
    const id = setTimeout(() => setHint(null), 1800);
    return () => clearTimeout(id);
  }, [hint]);

  // Hamle değerlendirmesi kısa süre görünür.
  useEffect(() => {
    if (moveFeedback === null) return;
    const id = setTimeout(() => setFeedbackExpired(moveFeedback.id), 2500);
    return () => clearTimeout(id);
  }, [moveFeedback]);

  const hand = useMemo(() => sortForHand(view.hand, suitOrderOf(settings.suitOrder), settings.rankOrder), [view, settings.suitOrder, settings.rankOrder]);
  const hasCoach = coach !== null;
  const inference = useMemo(() => (hasCoach && view.contract !== null ? infer(view) : null), [view, hasCoach]);

  const legal = heldTrick || !myTurn ? [] : legalCardsFromView(view);
  const plays = heldTrick ? heldTrick.plays : view.currentTrick.plays;
  const timing = timingFor(settings);
  const handOver = (view.phase === "handComplete" || view.phase === "gameOver") && !heldTrick;
  const round = Math.floor(view.handIndex / 4) + 1;
  const played = view.trickHistory.length * 4 + view.currentTrick.plays.length;
  const timerFor = (seat: Seat) =>
    online?.timer && !heldTrick && !handOver && online.timer.seats.includes(seat) ? <Countdown deadline={online.timer.deadline} /> : null;

  const showHint = (text: string) => setHint({ id: Date.now(), text });
  const supports = training.supports;
  const active = trainingActive(training);
  const lastHand = view.history[view.history.length - 1];
  // "El analizi" çalışma türünde analiz el bitince kendiliğinden açılır.
  const showAnalysis =
    handOver && lastHand !== undefined && active && (panel === "analysis" || (training.study === "analysis" && analysisClosedFor !== lastHand.handIndex));
  const level = matchingLevel(training);
  const levelLabel = level
    ? format(strings.coach.levelSuffix, {
        level: strings.training.levels[level],
      })
    : strings.coach.customLevel;

  // Koç önerisi: sıra sendeyse ve öneri bu ana aitse.
  const key = adviceKey(view);
  const adviceNow = currentAdvice !== null && currentAdvice.key === key ? currentAdvice.advice : null;
  const cardAdvice = adviceNow?.kind === "card" ? adviceNow : null;
  const contractAdvice = adviceNow?.kind === "contract" ? adviceNow : null;
  const live = active && liveSuggestions(training);
  const wantSuggestion = live && key !== null && dismissedKey !== key && !offerRedeal && !handOver && (training.timing === "immediate" || askedKey === key);
  const showBalloon = wantSuggestion && myTurn && (cardAdvice !== null || askedKey === key);
  const voids = inference && supports.voids ? inference.voids : null;
  const facts = inference ? voidFacts(inference) : [];
  const counter = supports.penaltyCounter ? remainingText(view) : null;

  const onCoach = () => {
    if (!supports.suggestion) showHint(t.coachOff);
    else if (training.timing === "handEnd") showHint(t.coachAtHandEnd);
    else if (key === null || (!myTurn && !selecting)) showHint(t.coachWait);
    else if (showBalloon && cardAdvice !== null) setPanel("why");
    else {
      setAskedKey(key);
      setDismissedKey(null);
    }
  };
  const onTracker = () => {
    if (!supports.tracker) showHint(t.trackerOff);
    else setPanel("tracker");
  };
  const onIllegal = (card: CardId) => {
    if (settings.vibration) vibrate(30);
    // Alınan el toplanırken sıra bana geçmiş olsa da kart atılamaz; seçim ya da soru açıkken de. Kural nedeni aranmaz.
    if (heldTrick || selecting || offerRedeal) return;
    showHint(strings.illegal[illegalReason(view, card, legal)]);
  };

  // Kontrat belli olunca ortada büyük duyuru (ilk karttan önce, el başına bir kez).
  const announceMs = view.contract !== null ? announceFor(settings, view.selector === HUMAN_SEAT) : 0;
  const showAnnounce =
    announceMs > 0 &&
    view.phase === "play" &&
    plays.length === 0 &&
    view.trickHistory.length === 0 &&
    announcedHand !== view.handIndex &&
    !offerRedeal &&
    !online?.waitNote;

  // Yerde kart yokken, elin başında kimin ne seçtiği.
  let announcement: string | null = null;
  if (plays.length === 0 && view.trickHistory.length === 0) {
    if (online?.waitNote) announcement = online.waitNote;
    else if (view.phase === "select" && view.selector !== HUMAN_SEAT) announcement = format(t.choosing, { name: names[view.selector]! });
    else if (view.phase === "play" && view.contract !== null && view.selector !== HUMAN_SEAT && announceMs === 0) {
      announcement = `${format(t.selected, { name: names[view.selector]! })} · ${contractName(view.contract, view.trump)}`;
    }
  }

  // Kart nereden geldi, nereye gitti: rakibin kartı kutusundan gelir, toplanan el kazananın
  // kutusuna kapanarak gider, yeni elde kartlar ortadan kapalı dağıtılır.
  const lastTrick = view.trickHistory.at(-1);
  const dealing = view.trickHistory.length === 0 && view.currentTrick.plays.length === 0;
  const flights: FlightHints = {
    fresh: dealing,
    origin(key) {
      const card = key.slice(2);
      if (view.hand.includes(card as CardId)) return dealing ? { anchor: "center", faceDown: true } : null;
      const play = plays.find((p) => p.card === card);
      return play && play.seat !== HUMAN_SEAT ? { anchor: `seat-${play.seat}` } : null;
    },
    dest(key) {
      const card = key.slice(2);
      return lastTrick?.plays.some((p) => p.card === card) ? { anchor: `seat-${lastTrick.winner}`, faceDown: true } : null;
    },
    extra:
      dealing && view.hand.length === 13
        ? ([1, 2, 3] as const).map((seat) => ({
            id: `deal-${view.handIndex}-${seat}`,
            from: "center",
            to: `seat-${seat}`,
            kind: "card" as const,
            count: 3,
          }))
        : [],
  };

  const mySeat = reactions?.mySeat ?? 0;
  const moment = useMemo(() => {
    const m = kingMoment(view);
    return m && { ...m, winners: (m.winners ?? []).map((seat) => unrotateSeat(seat as Seat, mySeat)) };
  }, [view, mySeat]);
  const place = useCallback((seat: number) => rotateSeat(seat as Seat, mySeat), [mySeat]);

  return (
    <FlightProvider rootRef={rootRef} scale={motionScale(settings)} templates={{ card: <CardBack />, tile: null }}>
      <FlightHintsOf hints={flights} />
      <main ref={rootRef} className={[s.screen, s.kingScreen].join(" ")}>
        <div className={s.topBar}>
          <span className={s.exitButton}>
            <ExitButton className={[s.roundButton, s.barButton].join(" ")} online={online !== undefined} onExit={actions.toMenu} />
            {pause && <PauseButton className={[s.roundButton, s.barButton].join(" ")} control={pause} online={online !== undefined} />}
          </span>
          <Scoreboard rows={ranked(SEATS.map((seat) => ({ seats: [seat], score: liveTotal(view, seat) })), 0)} me={0} names={names} rootRef={rootRef} detail={{ label: strings.kingHands.tab, content: <HandsTable view={view} names={names} /> }} />
          <button ref={chipRef} type="button" className={s.chip} onClick={() => setShowRule((v) => !v)} aria-expanded={showRule}>
            <ContractIcon contract={view.contract} trump={view.trump} />
            <span className={s.chipText}>
              <span className={s.chipTitle}>{view.contract ? contractName(view.contract, view.trump) : t.choosingTitle}</span>
              <span className={s.chipSub}>
                {format(t.handOf, {
                  hand: view.handIndex + 1,
                  total: view.totalHands,
                  round,
                })}
              </span>
            </span>
          </button>
          <span className={s.topButtons}>
            {online !== null && online !== undefined && <VoiceButton className={[s.roundButton, s.barButton].join(" ")} />}
            <MailButton className={[s.roundButton, s.barButton].join(" ")} onlyWithMail />
            <TurnButton className={[s.roundButton, s.barButton].join(" ")} />
            <button type="button" className={[s.roundButton, s.barButton].join(" ")} aria-label={t.menu} onClick={() => setMenuOpen(true)}>
              <MenuIcon size={20} />
            </button>
          </span>
        </div>
        {counter && !showRule && (
          <p className={cs.counter} data-testid="penalty-counter">
            {counter}
          </p>
        )}
        {showRule && view.contract && (
          <p className={s.rulePop} role="status">
            {strings.contractRules[view.contract]}
          </p>
        )}

        <div className={s.middle} data-anchor="center">
          {([1, 2, 3] as const).map((seat) => (
            <OpponentPlate
              key={seat}
              view={view}
              seat={seat}
              name={names[seat]!}
              character={characters?.[seat] ?? null}
              rating={online?.rating(seat) ?? null}
              flash={flash}
              voids={voids ? voids[seat] : null}
              note={online?.seatNote(seat) ?? null}
              timer={timerFor(seat)}
            />
          ))}
          <TrickArea
            plays={plays}
            names={names}
            collectTo={heldTrick?.winner ?? null}
            collectDelay={Math.max(0, timing.trickHold - COLLECT * motionScale(settings))}
            flying
          >
            {/* Liste içinde: paragraf değil (liste yalnız kart öğesi taşır, erişilebilirlik). */}
            {announcement && <span className={s.announce}>{announcement}</span>}
          </TrickArea>
          {showAnnounce && (
            <ContractAnnounce
              key={view.handIndex}
              view={view}
              names={names}
              durationMs={announceMs}
              targetRef={chipRef}
              onDone={() => setAnnouncedHand(view.handIndex)}
            />
          )}
          {selecting && <ContractPanel view={view} names={names} advice={wantSuggestion ? contractAdvice : null} onSelect={actions.selectContract} />}
          {offerRedeal && (
            <section className={s.redeal} role="alert">
              <p>{t.redealPrompt}</p>
              <div className={s.buttonRow}>
                <button type="button" className={s.secondary} onClick={actions.declineRedeal}>
                  {t.keepHand}
                </button>
                <button type="button" className={s.primary} onClick={actions.requestRedeal}>
                  {t.redeal}
                </button>
              </div>
            </section>
          )}
          {showBalloon && !hint && <CoachBalloon advice={cardAdvice} names={names} onWhy={() => setPanel("why")} />}
          {!showBalloon && !hint && moveFeedback !== null && feedbackExpired !== moveFeedback.id && <MoveFeedbackToast move={moveFeedback.move} />}
          {hint && (
            <p key={hint.id} className={s.hint} role="status">
              {hint.text}
            </p>
          )}
        </div>

        {banner}
        <div className={s.controls} style={{ position: "relative" }}>
          {coach && supports.undo && canUndo && view.phase === "play" && !selecting && (
            <button
              type="button"
              className={cs.undo}
              onClick={() => {
                coach.undoMove();
                showHint(t.undone);
              }}
            >
              {t.undo}
            </button>
          )}
          {/* Destek kapalıysa düğmesi de yok: masa yalnız oyundan ibaret. */}
          {coach && supports.tracker ? (
            <button type="button" className={s.roundButton} aria-label={format(t.tracker, { n: played })} onClick={onTracker}>
              <GridIcon size={22} />
              {supports.tracker && played > 0 && <span className={s.badge}>{played}</span>}
            </button>
          ) : (
            <span className={s.roundSpacer} aria-hidden="true" />
          )}
          <div className={[s.myPlate, myTurn ? s.myTurn : ""].join(" ")} data-seat={HUMAN_SEAT} data-starter={view.selector === HUMAN_SEAT || undefined} {...mine.props}>
            {mine.badge}
            <span className={s.plateName}>
              {names[HUMAN_SEAT]} {formatScore(liveTotal(view, HUMAN_SEAT))}
            </span>
            <Taken view={view} seat={HUMAN_SEAT} />
            {myTurn && <span className={s.turnText}>{t.yourTurn}</span>}
            {timerFor(HUMAN_SEAT)}
            {view.selector === HUMAN_SEAT && <TeaGlass />}
            <Flash flash={flash} seat={HUMAN_SEAT} />
          </div>
          {coach && supports.suggestion ? (
            <button type="button" className={[s.roundButton, live ? cs.coachOn : ""].join(" ")} aria-label={t.coach} aria-pressed={live} onClick={onCoach}>
              <BulbIcon size={22} />
            </button>
          ) : (
            <span className={s.roundSpacer} aria-hidden="true" />
          )}
        </div>

        <FanHand
          cards={hand}
          legal={legal}
          active={myTurn && !offerRedeal}
          playStyle={settings.playStyle}
          // Çevrimiçinde yasal olmayan kartlar hep soluk: kural yardımıdır, strateji ipucu değil.
          dimIllegal={coach !== null && supports.dimIllegal}
          suggested={showBalloon && cardAdvice ? cardAdvice.best : null}
          onPlay={actions.playCard}
          onIllegal={onIllegal}
        />

        {handOver && !showAnalysis && panel !== "share" && (
          <HandSummary
            view={view}
            names={names}
            onAnalysis={active ? () => setPanel("analysis") : undefined}
            onNext={actions.nextHand}
            onNewGame={actions.newGame}
            onMenu={actions.toMenu}
            onShare={() => setPanel("share")}
            waiting={online?.summaryWaiting ?? null}
            rematch={online?.rematch}
          />
        )}
        {panel === "share" && view.phase === "gameOver" && <GameShare view={view} names={names} date={createdAt} onClose={() => setPanel(null)} />}
        {showAnalysis && (
          <AnalysisSheet
            moves={coachLog.filter((m) => m.handIndex === lastHand.handIndex)}
            handIndex={lastHand.handIndex}
            contract={contractName(lastHand.contract, lastHand.trump)}
            names={names}
            onClose={() => {
              setPanel(null);
              setAnalysisClosedFor(lastHand.handIndex);
            }}
          />
        )}
        {panel === "why" && cardAdvice !== null && myTurn && (
          <WhySheet
            advice={cardAdvice}
            view={view}
            names={names}
            levelLabel={levelLabel}
            onPlay={(card) => {
              setPanel(null);
              actions.playCard(card);
            }}
            onSelf={() => {
              setPanel(null);
              setDismissedKey(key);
            }}
            onClose={() => setPanel(null)}
          />
        )}
        {panel === "tracker" && supports.tracker && (
          <TrackerSheet
            view={view}
            names={names}
            facts={facts}
            remaining={remainingText(view)}
            mode={training.trackerMode}
            onMode={(trackerMode) => coach?.updateTraining({ ...training, trackerMode })}
            onClose={() => setPanel(null)}
          />
        )}
        <Reactions
          rootRef={rootRef}
          game="king"
          me={mySeat}
          place={place}
          names={reactions?.names ?? names}
          bots={reactions?.bots ?? LOCAL_BOTS}
          incoming={reactions?.incoming ?? null}
          send={reactions?.send}
          moment={moment}
          stamp={`${view.handIndex}-${view.trickHistory.length}-${view.currentTrick.plays.length}`}
          myTurn={myTurn || selecting}
          teaseSlow
          still={motionScale(settings) === 0}
        />
        {menuOpen && renderMenu(() => setMenuOpen(false))}
        {pause && <PauseVeil control={pause} online={online !== undefined} onExit={actions.toMenu} />}
      </main>
    </FlightProvider>
  );
}
