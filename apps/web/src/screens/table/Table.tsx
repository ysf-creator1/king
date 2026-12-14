import { legalCardsFromView, viewFor, type CardId, type PlayerView, type Seat } from "@king/engine";
import { useEffect, useMemo, useState } from "react";
import { ContractIcon } from "../../components/ContractIcon";
import { FanHand } from "../../components/FanHand";
import { BulbIcon, GridIcon, MenuIcon } from "../../components/icons";
import { illegalReason } from "../../game/illegal";
import { sortForHand } from "../../game/fan";
import { HUMAN_SEAT } from "../../game/session";
import { redealOffered, type ScoreFlash } from "../../game/store";
import { timingFor } from "../../game/settings";
import { useGame, useGameStore } from "../../game/useGame";
import { contractName, format, formatScore, strings } from "../../i18n";
import { ContractPanel } from "./ContractPanel";
import { HandSummary } from "./HandSummary";
import { TableMenu } from "./TableMenu";
import { TrickArea } from "./TrickArea";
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

function OpponentPlate({ view, seat, name, flash }: { view: PlayerView; seat: Exclude<Seat, 0>; name: string; flash: ScoreFlash | null }) {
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
  const [menuOpen, setMenuOpen] = useState(false);
  const [hint, setHint] = useState<{ id: number; text: string } | null>(null);
  const [showRule, setShowRule] = useState(false);

  useEffect(() => {
    if (hint === null) return;
    const id = setTimeout(() => setHint(null), 1800);
    return () => clearTimeout(id);
  }, [hint]);

  const view = useMemo(() => (session ? viewFor(session.state, HUMAN_SEAT) : null), [session]);
  const hand = useMemo(() => (view ? sortForHand(view.hand) : []), [view]);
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
  const onIllegal = (card: CardId) => {
    navigator.vibrate?.(30);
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
      {showRule && view.contract && (
        <p className={s.rulePop} role="status">
          {strings.contractRules[view.contract]}
        </p>
      )}

      <div className={s.middle}>
        {([1, 2, 3] as const).map((seat) => (
          <OpponentPlate key={seat} view={view} seat={seat} name={names[seat]!} flash={flash} />
        ))}
        <TrickArea plays={plays} names={names} collectTo={heldTrick?.winner ?? null} collectDelay={Math.max(0, timing.trickHold - 320)}>
          {announcement && <p className={s.announce}>{announcement}</p>}
        </TrickArea>
        {selecting && <ContractPanel view={view} onSelect={actions.selectContract} />}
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
        {hint && (
          <p key={hint.id} className={s.hint} role="status">
            {hint.text}
          </p>
        )}
      </div>

      <div className={s.controls}>
        <button type="button" className={s.roundButton} aria-label={format(t.tracker, { n: played })} onClick={() => showHint(t.tutorSoon)}>
          <GridIcon size={22} />
          {played > 0 && <span className={s.badge}>{played}</span>}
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
        <button type="button" className={s.roundButton} aria-label={t.coach} aria-pressed={false} onClick={() => showHint(t.tutorSoon)}>
          <BulbIcon size={22} />
        </button>
      </div>

      <FanHand
        cards={hand}
        legal={legal}
        active={myTurn && !offerRedeal}
        oneTapPlay={settings.oneTapPlay}
        onPlay={actions.playCard}
        onIllegal={onIllegal}
      />

      {handOver && (
        <HandSummary
          view={view}
          names={names}
          onNext={actions.nextHand}
          onNewGame={() => actions.goTo("newGame")}
          onMenu={actions.leaveTable}
        />
      )}
      {menuOpen && (
        <TableMenu
          onClose={() => setMenuOpen(false)}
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
