import { infer, voidFacts } from "@king/ai";
import { legalCardsFromView, viewFor, type CardId, type PlayerView, type Seat, type Suit } from "@king/engine";
import { useEffect, useMemo, useState } from "react";
import { ContractIcon } from "../../components/ContractIcon";
import { FanHand } from "../../components/FanHand";
import { BulbIcon, GridIcon, MenuIcon } from "../../components/icons";
import { adviceKey } from "../../game/coach";
import { illegalReason } from "../../game/illegal";
import { remainingText } from "../../game/tracking";
import { liveSuggestions, matchingLevel, trainingActive } from "../../game/training";
import { sortForHand } from "../../game/fan";
import { HUMAN_SEAT } from "../../game/session";
import { redealOffered, type ScoreFlash } from "../../game/store";
import { vibrate } from "../../game/feedback";
import { suitOrderOf, timingFor } from "../../game/settings";
import { useGame, useGameStore } from "../../game/useGame";
import { contractName, format, formatScore, strings } from "../../i18n";
import { ContractPanel } from "./ContractPanel";
import { GameShare } from "./GameShare";
import { HandSummary } from "./HandSummary";
import { TableMenu } from "./TableMenu";
import { TrickArea } from "./TrickArea";
import { AnalysisSheet, CoachBalloon, MoveFeedbackToast, TrackerSheet, VoidBadge, WhySheet } from "./CoachViews";
import cs from "./Coach.module.css";
import s from "./Table.module.css";

const t = strings.table;

/** Ekrandaki yer: 1. koltuk sağda, 2. üstte, 3. solda (KURALLAR §9: ccw yönünde sıradaki sağdaki). */
const PLATE_CLASS: Record<Exclude<Seat, 0>, string> = { 1: s.plateRight!, 2: s.plateTop!, 3: s.plateLeft! };

function Flash({ flash, seat }: { flash: ScoreFlash | null; seat: Seat }) {
  const delta = flash?.deltas[seat] ?? 0;
  if (!flash || delta === 0) return null;
  return (
    <span key={flash.id} className={[s.flash, delta < 0 ? s.neg : s.pos].join(" ")} aria-hidden="true">
      {formatScore(delta)}
    </span>
  );
}

function OpponentPlate({
  view,
  seat,
  name,
  flash,
  voids,
}: {
  view: PlayerView;
  seat: Exclude<Seat, 0>;
  name: string;
  flash: ScoreFlash | null;
  voids: readonly Suit[] | null;
}) {
  const turn = view.turn === seat && view.phase === "play";
  const choosing = view.phase === "select" && view.selector === seat;
  return (
    <div className={[s.plate, PLATE_CLASS[seat], turn || choosing ? s.active : ""].join(" ")} data-seat={seat}>
      <span className={s.avatar} aria-hidden="true">
        {name.charAt(0)}
      </span>
      <span className={s.plateText}>
        <span className={s.plateName}>{name}</span>
        <span className={s.plateScore}>
          <span>{formatScore(view.totals[seat])}</span>
          {seat === 2 && <span aria-hidden="true">·</span>}
          <span className={s.plateTricks}>{format(t.tricks, { n: view.tricksTaken[seat] })}</span>
        </span>
        {voids && <VoidBadge suits={voids} name={name} />}
      </span>
      <Flash flash={flash} seat={seat} />
    </div>
  );
}

/** Oyun masası (MasaV2, görseller 03–06). */
export function Table() {
  const store = useGameStore();
  const session = useGame((st) => st.session);
  const heldTrick = useGame((st) => st.heldTrick);
  const flash = useGame((st) => st.flash);
  const redealDeclined = useGame((st) => st.redealDeclined);
  const settings = useGame((st) => st.settings);
  const training = useGame((st) => st.training);
  const currentAdvice = useGame((st) => st.advice);
  const coachLog = useGame((st) => st.coachLog);
  const moveFeedback = useGame((st) => st.moveFeedback);
  const canUndo = useGame((st) => st.undo !== null);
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

  const view = useMemo(() => (session ? viewFor(session.state, HUMAN_SEAT) : null), [session]);
  const hand = useMemo(
    () => (view ? sortForHand(view.hand, suitOrderOf(settings.suitOrder), settings.rankOrder) : []),
    [view, settings.suitOrder, settings.rankOrder],
  );
  const inference = useMemo(() => (view && view.contract !== null ? infer(view) : null), [view]);
  if (!session || !view) return null;

  const actions = store.getState();
  const names = session.seats.map((seat) => seat.name);
  const legal = heldTrick ? [] : legalCardsFromView(view);
  const myTurn = view.phase === "play" && view.turn === HUMAN_SEAT && heldTrick === null;
  const plays = heldTrick ? heldTrick.plays : view.currentTrick.plays;
  const timing = timingFor(settings.speed);
  const offerRedeal = !heldTrick && redealOffered(session, redealDeclined);
  const selecting = view.phase === "select" && view.selector === HUMAN_SEAT && !heldTrick;
  const handOver = (view.phase === "handComplete" || view.phase === "gameOver") && !heldTrick;
  const round = Math.floor(view.handIndex / 4) + 1;
  const played = view.trickHistory.length * 4 + view.currentTrick.plays.length;

  const showHint = (text: string) => setHint({ id: Date.now(), text });
  const supports = training.supports;
  const active = trainingActive(training);
  const lastHand = view.history[view.history.length - 1];
  // "El analizi" çalışma türünde analiz el bitince kendiliğinden açılır.
  const showAnalysis =
    handOver && lastHand !== undefined && active && (panel === "analysis" || (training.study === "analysis" && analysisClosedFor !== lastHand.handIndex));
  const level = matchingLevel(training);
  const levelLabel = level ? format(strings.coach.levelSuffix, { level: strings.training.levels[level] }) : strings.coach.customLevel;

  // Koç önerisi: sıra sendeyse ve öneri bu ana aitse.
  const key = adviceKey(view);
  const adviceNow = currentAdvice !== null && currentAdvice.key === key ? currentAdvice.advice : null;
  const cardAdvice = adviceNow?.kind === "card" ? adviceNow : null;
  const contractAdvice = adviceNow?.kind === "contract" ? adviceNow : null;
  const live = active && liveSuggestions(training);
  const wantSuggestion =
    live && key !== null && dismissedKey !== key && !offerRedeal && !handOver && (training.timing === "immediate" || askedKey === key);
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
    showHint(strings.illegal[illegalReason(view, card, legal)]);
  };

  // Yerde kart yokken, elin başında kimin ne seçtiği.
  let announcement: string | null = null;
  if (plays.length === 0 && view.trickHistory.length === 0) {
    if (view.phase === "select" && view.selector !== HUMAN_SEAT) announcement = format(t.choosing, { name: names[view.selector]! });
    else if (view.phase === "play" && view.contract !== null && view.selector !== HUMAN_SEAT) {
      announcement = `${format(t.selected, { name: names[view.selector]! })} · ${contractName(view.contract, view.trump)}`;
    }
  }

  return (
    <main className={s.screen}>
      <div className={s.topBar}>
        <button type="button" className={s.chip} onClick={() => setShowRule((v) => !v)} aria-expanded={showRule}>
          <ContractIcon contract={view.contract} trump={view.trump} />
          <span className={s.chipText}>
            <span className={s.chipTitle}>{view.contract ? contractName(view.contract, view.trump) : t.choosingTitle}</span>
            <span className={s.chipSub}>{format(t.handOf, { hand: view.handIndex + 1, total: view.totalHands, round })}</span>
          </span>
        </button>
        <button type="button" className={s.roundButton} aria-label={t.menu} onClick={() => setMenuOpen(true)}>
          <MenuIcon size={20} />
        </button>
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

      <div className={s.middle}>
        {([1, 2, 3] as const).map((seat) => (
          <OpponentPlate key={seat} view={view} seat={seat} name={names[seat]!} flash={flash} voids={voids ? voids[seat] : null} />
        ))}
        <TrickArea plays={plays} names={names} collectTo={heldTrick?.winner ?? null} collectDelay={Math.max(0, timing.trickHold - 320)}>
          {announcement && <p className={s.announce}>{announcement}</p>}
        </TrickArea>
        {selecting && (
          <ContractPanel view={view} names={names} advice={wantSuggestion ? contractAdvice : null} onSelect={actions.selectContract} />
        )}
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

      <div className={s.controls} style={{ position: "relative" }}>
        {supports.undo && canUndo && view.phase === "play" && !selecting && (
          <button
            type="button"
            className={cs.undo}
            onClick={() => {
              actions.undoMove();
              showHint(t.undone);
            }}
          >
            {t.undo}
          </button>
        )}
        <button type="button" className={s.roundButton} aria-label={format(t.tracker, { n: played })} onClick={onTracker}>
          <GridIcon size={22} />
          {supports.tracker && played > 0 && <span className={s.badge}>{played}</span>}
        </button>
        <div className={[s.myPlate, myTurn ? s.myTurn : ""].join(" ")} data-seat={HUMAN_SEAT}>
          <span className={s.plateName}>
            {names[HUMAN_SEAT]} {formatScore(view.totals[HUMAN_SEAT])}
          </span>
          {myTurn ? (
            <span className={s.turnText}>{t.yourTurn}</span>
          ) : (
            <span className={s.plateTricks}>{format(t.tricks, { n: view.tricksTaken[HUMAN_SEAT] })}</span>
          )}
          <Flash flash={flash} seat={HUMAN_SEAT} />
        </div>
        <button type="button" className={[s.roundButton, live ? cs.coachOn : ""].join(" ")} aria-label={t.coach} aria-pressed={live} onClick={onCoach}>
          <BulbIcon size={22} />
        </button>
      </div>

      <FanHand
        cards={hand}
        legal={legal}
        active={myTurn && !offerRedeal}
        playStyle={settings.playStyle}
        dimIllegal={supports.dimIllegal}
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
          onNewGame={() => actions.goTo("newGame")}
          onMenu={actions.leaveTable}
          onShare={() => setPanel("share")}
        />
      )}
      {panel === "share" && view.phase === "gameOver" && (
        <GameShare view={view} names={names} date={session.createdAt} onClose={() => setPanel(null)} />
      )}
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
          onMode={(trackerMode) => actions.updateTraining({ ...training, trackerMode })}
          onClose={() => setPanel(null)}
        />
      )}
      {menuOpen && (
        <TableMenu
          onClose={() => setMenuOpen(false)}
          onTraining={() => {
            setMenuOpen(false);
            actions.openTraining();
          }}
          onSettings={() => {
            setMenuOpen(false);
            actions.openScreen("settings");
          }}
          onLeave={() => {
            setMenuOpen(false);
            actions.leaveTable();
          }}
          onAbandon={() => {
            setMenuOpen(false);
            actions.abandonGame();
          }}
        />
      )}
    </main>
  );
}
