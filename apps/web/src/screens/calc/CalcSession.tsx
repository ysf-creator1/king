import { SEATS, SUITS, handUnits, type PerSeat, type Seat } from "@king/engine";
import { useEffect, useMemo, useState } from "react";
import { BackIcon, ShareIcon } from "../../components/icons";
import { Sheet } from "../../components/Sheet";
import { RED_SUITS, SuitIcon } from "../../components/SuitIcon";
import { format, formatScore, strings } from "../../i18n";
import {
  canDeleteHand,
  checkCounts,
  contractChips,
  draftIndex,
  draftProblem,
  handLimit,
  handScores,
  isFinished,
  kingMade,
  linesOf,
  rightsOf,
  totals,
  winners,
  zeroSumCheck,
  type CalcSession as Session,
  type ContractChip,
  type Draft,
} from "../../scorekeeper/model";
import { joinNames, type ShareCardInput } from "../../scorekeeper/shareCard";
import { currentSession } from "../../scorekeeper/store";
import { useCalc, useCalcStore } from "../../scorekeeper/useCalc";
import { ShareSheet } from "./ShareSheet";
import s from "./Calc.module.css";

const t = strings.calc;
const RECENT_ROWS = 6;

type Panel = null | "share" | "names" | "selector";

function PlayerCards({ session, selector, onEdit }: { session: Session; selector: Seat | null; onEdit: () => void }) {
  const sums = totals(session);
  const secmeli = session.rules.selectionMode === "secmeli";
  return (
    <div className={s.players}>
      {SEATS.map((seat) => {
        const rights = rightsOf(session, seat);
        return (
          <button
            key={seat}
            type="button"
            className={[s.player, seat === selector ? s.playerSelecting : ""].join(" ")}
            onClick={onEdit}
            aria-label={`${session.players[seat]} ${formatScore(sums[seat])}${secmeli ? `, ${format(t.rightsLeft, { p: rights.penaltiesLeft, k: rights.trumpsLeft })}` : ""}`}
          >
            <span className={s.playerName}>{session.players[seat]}</span>
            <span className={[s.playerTotal, sums[seat] >= 0 ? s.pos : s.neg].join(" ")}>{formatScore(sums[seat])}</span>
            {secmeli && (
              <span className={s.playerRights}>{format(t.rightsLeft, { p: rights.penaltiesLeft, k: rights.trumpsLeft })}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function chipLabel(chip: ContractChip, naturel: boolean): string {
  const name = strings.contractsShort[chip.kind];
  return naturel ? name : format(t.chip, { name, used: chip.used, limit: chip.limit });
}

/** Kilitli çiplerin nedenleri ("used" çipin kendisinde üstü çizili görünür). */
function blockedNote(chips: readonly ContractChip[], firstHands: number): string | null {
  const reasons = new Set<string>();
  for (const c of chips) {
    if (c.blocked === null || c.blocked === "used") continue;
    reasons.add(format(t.blocked[c.blocked], { n: firstHands }));
  }
  return reasons.size > 0 ? [...reasons].join(" · ") : null;
}

function Entry({ session, draft, onPickSelector }: { session: Session; draft: Draft; onPickSelector: () => void }) {
  const store = useCalcStore();
  const index = draftIndex(session, draft);
  const naturel = session.rules.selectionMode === "naturel";
  const chips = contractChips(session, index, draft.selector, draft.editIndex);
  const problem = draftProblem(session, draft);
  const unit = draft.contract ? session.rules.scores[draft.contract] : 0;
  const max = draft.contract ? handUnits(draft.contract) : 0;
  const check = draft.contract ? checkCounts(draft.contract, draft.counts) : null;
  const editing = draft.editIndex !== null;
  const note = blockedNote(chips, session.rules.firstHandsPenaltyOnly);
  const st = store.getState();

  let message: { text: string; ok: boolean } | null = null;
  if (problem === "noContract") message = { text: t.pickContract, ok: false };
  else if (problem === "notAllowed") message = { text: t.notAllowed, ok: false };
  else if (problem === "noTrump") message = { text: t.pickTrump, ok: false };
  else if (check && draft.contract) {
    const total = formatScore(check.sum * unit);
    if (check.ok) message = { text: `✓ ${format(t.checkOk, { sum: check.sum, need: check.need, total })}`, ok: true };
    else {
      const diff = check.need - check.sum;
      message = {
        text: `! ${format(diff > 0 ? t.checkMissing : t.checkExtra, { sum: check.sum, need: check.need, n: Math.abs(diff) })}`,
        ok: false,
      };
    }
  }

  return (
    <section className={s.entry} aria-labelledby="entry-title">
      <div className={s.entryHead}>
        <h2 className={s.entryTitle} id="entry-title">
          {format(editing ? t.editingHand : t.handOf, { hand: index + 1, total: handLimit(session) })}{" "}
          <button type="button" className={s.selectorButton} onClick={onPickSelector} aria-label={`${t.selector}: ${session.players[draft.selector]}`}>
            {session.players[draft.selector]}
          </button>
        </h2>
        <span className={s.muted}>{t.whatPlayed}</span>
      </div>

      <div className={s.chips} role="radiogroup" aria-label={t.whatPlayed}>
        {chips.map((chip) => (
          <button
            key={chip.kind}
            type="button"
            role="radio"
            aria-checked={draft.contract === chip.kind}
            disabled={!chip.enabled}
            className={[s.chip, draft.contract === chip.kind ? s.chipOn : "", chip.blocked === "used" ? s.chipUsed : ""].join(" ")}
            onClick={() => st.pickContract(chip.kind)}
          >
            {chipLabel(chip, naturel)}
          </button>
        ))}
      </div>
      {chips.length > 0 && chips.every((c) => !c.enabled) && <span className={[s.check, s.bad].join(" ")}>{t.noOptions}</span>}
      {note && <span className={s.muted}>{note}</span>}

      {draft.contract === "koz" && (
        <div className={s.suits} role="radiogroup" aria-label={t.trumpSuit}>
          <span className={s.suitLabel}>{t.trumpSuit}</span>
          {SUITS.map((suit) => (
            <button
              key={suit}
              type="button"
              role="radio"
              aria-checked={draft.trump === suit}
              aria-label={strings.suits[suit]}
              className={[draft.trump === suit ? s.suitOn : s.suit, RED_SUITS.has(suit) ? s.red : s.black].join(" ")}
              onClick={() => st.pickTrump(suit)}
            >
              <SuitIcon suit={suit} size={22} />
            </button>
          ))}
        </div>
      )}

      {draft.contract && (
        <div className={s.rows}>
          {SEATS.map((seat) => {
            const n = draft.counts[seat];
            const name = session.players[seat];
            const pts = n * unit;
            return (
              <div key={seat} className={s.row}>
                <span className={s.rowName}>{name}</span>
                <button
                  type="button"
                  className={s.step}
                  aria-label={format(t.decrease, { name })}
                  disabled={n <= 0}
                  onClick={() => st.bump(seat, -1)}
                >
                  −
                </button>
                <span className={s.count} aria-live="polite" aria-label={format(t.countOf, { name, n, unit: t.units[draft.contract!] })}>
                  {n}
                </span>
                <button
                  type="button"
                  className={s.step}
                  aria-label={format(t.increase, { name })}
                  disabled={n >= max}
                  onClick={() => st.bump(seat, 1)}
                >
                  +
                </button>
                <span className={[s.points, pts > 0 ? s.posCream : pts < 0 ? s.negCream : ""].join(" ")}>{formatScore(pts)}</span>
              </div>
            );
          })}
        </div>
      )}

      {message && (
        <span className={[s.check, message.ok ? s.ok : s.bad].join(" ")} role="status">
          {message.text}
        </span>
      )}

      {editing ? (
        <>
          <button type="button" className={s.primary} disabled={problem !== null} onClick={() => st.saveDraft()}>
            {t.saveEdit}
          </button>
          <div className={s.actions}>
            <button
              type="button"
              className={s.danger}
              disabled={!canDeleteHand(session, draft.editIndex!)}
              title={canDeleteHand(session, draft.editIndex!) ? undefined : t.naturelOnlyLast}
              onClick={() => st.deleteHand(draft.editIndex!)}
            >
              {t.deleteHand}
            </button>
            <button type="button" className={s.secondary} onClick={() => st.cancelEdit()}>
              {t.cancel}
            </button>
          </div>
          {!canDeleteHand(session, draft.editIndex!) && <span className={s.muted}>{t.naturelOnlyLast}</span>}
        </>
      ) : (
        <button type="button" className={s.primary} disabled={problem !== null} onClick={() => st.saveDraft()}>
          {t.saveHand}
        </button>
      )}
    </section>
  );
}

function GameOver({ session, onShare }: { session: Session; onShare: () => void }) {
  const store = useCalcStore();
  const king = kingMade(session);
  const names = joinNames(winners(session).map((w) => session.players[w]));
  const check = zeroSumCheck(session);
  return (
    <section className={s.over} aria-labelledby="over-title">
      <span className={s.muted}>{t.gameOver}</span>
      <h2 className={s.overTitle} id="over-title">
        {king ? format(t.kingMade, { name: session.players[king.seat] }) : format(t.won, { names })}
      </h2>
      <span className={[s.check, check.ok ? s.ok : s.bad].join(" ")}>
        {check.ok
          ? `${format(t.zeroOk, { total: formatScore(check.total) })} ✓`
          : format(t.zeroBad, { total: formatScore(check.total), expected: formatScore(check.expected) })}
      </span>
      <button type="button" className={s.primary} onClick={onShare}>
        {t.shareImage}
      </button>
      <button type="button" className={s.secondary} onClick={() => store.getState().openSetup()}>
        {t.rematch}
      </button>
    </section>
  );
}

function HandTable({ session, editIndex }: { session: Session; editIndex: number | null }) {
  const store = useCalcStore();
  const [showAll, setShowAll] = useState(false);
  const canUndo = useCalc((st) => st.undoStack.length > 0);
  const hidden = showAll ? 0 : Math.max(0, session.hands.length - RECENT_ROWS);
  const rows = session.hands.map((h, i) => ({ h, i })).slice(hidden);

  return (
    <section className={s.table} aria-label={strings.calc.title}>
      <div className={s.tableHead} aria-hidden="true">
        <span>{t.tableNo}</span>
        <span>{t.tableGame}</span>
        {SEATS.map((seat) => (
          <span key={seat}>{session.players[seat]}</span>
        ))}
      </div>
      {session.hands.length === 0 && <p className={s.emptyTable}>{t.noHands}</p>}
      {rows.map(({ h, i }) => {
        const scores = handScores(h, session.rules);
        return (
          <button
            key={i}
            type="button"
            className={[s.tableRow, editIndex === i ? s.tableRowEditing : ""].join(" ")}
            aria-label={format(t.editRow, { hand: i + 1, contract: strings.contractsShort[h.contract] })}
            onClick={() => store.getState().editHand(i)}
          >
            <span className={s.no}>{i + 1}</span>
            <span className={s.game}>
              {strings.contractsShort[h.contract]}
              {h.trump && (
                <span className={RED_SUITS.has(h.trump) ? s.neg : undefined}>
                  <SuitIcon suit={h.trump} size={12} />
                </span>
              )}
            </span>
            {scores.map((v, seat) => (
              <span key={seat}>{formatScore(v)}</span>
            ))}
          </button>
        );
      })}
      <div className={s.tableFoot}>
        {hidden > 0 ? (
          <button type="button" className={s.link} onClick={() => setShowAll(true)}>
            {format(t.showAll, { n: hidden })} ›
          </button>
        ) : showAll && session.hands.length > RECENT_ROWS ? (
          <button type="button" className={s.link} onClick={() => setShowAll(false)}>
            {t.showLess}
          </button>
        ) : (
          <span />
        )}
        <button type="button" className={s.link} disabled={!canUndo} onClick={() => store.getState().undo()}>
          {t.undo}
        </button>
      </div>
    </section>
  );
}

function NamesSheet({ session, onClose }: { session: Session; onClose: () => void }) {
  const store = useCalcStore();
  const [name, setName] = useState(session.name);
  const [players, setPlayers] = useState<string[]>([...session.players]);
  return (
    <div className={s.sheetHost}>
      <Sheet title={t.editNames} onClose={onClose}>
        <label className={s.field}>
          <span className={s.label}>{t.sessionName}</span>
          <input className={s.input} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className={s.playerFields}>
          {players.map((p, i) => (
            <label key={i} className={s.field}>
              <span className={s.label}>{format(t.playerN, { n: i + 1 })}</span>
              <input
                className={s.input}
                value={p}
                maxLength={16}
                onChange={(e) => setPlayers((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))}
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          className={s.accentButton}
          onClick={() => {
            store.getState().rename(name, players as unknown as PerSeat<string>);
            onClose();
          }}
        >
          {t.save}
        </button>
      </Sheet>
    </div>
  );
}

function SelectorSheet({ session, selector, onClose }: { session: Session; selector: Seat; onClose: () => void }) {
  const store = useCalcStore();
  return (
    <div className={s.sheetHost}>
      <Sheet title={t.selector} onClose={onClose}>
        <div className={s.options} role="radiogroup" aria-label={t.selector}>
          {SEATS.map((seat) => (
            <button
              key={seat}
              type="button"
              role="radio"
              aria-checked={seat === selector}
              className={seat === selector ? s.optionOn : s.option}
              onClick={() => {
                store.getState().setSelector(seat);
                onClose();
              }}
            >
              {session.players[seat]}
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}

/** Hesaplayıcı: el girişi, haklar, tablo (design/screens/10-hesaplayici.png). */
export function CalcSessionScreen() {
  const store = useCalcStore();
  const session = useCalc(currentSession);
  const draft = useCalc((st) => st.draft);
  const notice = useCalc((st) => st.notice);
  const [panel, setPanel] = useState<Panel>(null);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => store.getState().clearNotice(), 2500);
    return () => clearTimeout(id);
  }, [notice, store]);

  const shareInput = useMemo<ShareCardInput | null>(
    () =>
      session && {
        sessionName: session.name,
        players: session.players,
        lines: linesOf(session),
        rules: session.rules,
        handLimit: handLimit(session),
        finished: isFinished(session),
        kingSeat: kingMade(session)?.seat ?? null,
        date: session.createdAt,
        source: t.card.sourceCalc,
      },
    [session],
  );

  if (!session || !draft || !shareInput) return null;
  const finished = isFinished(session);
  const showEntry = !finished || draft.editIndex !== null;

  return (
    <main className={s.screen}>
      <header className={s.header}>
        <div className={s.headLeft}>
          <button type="button" className={s.back} aria-label={strings.app.back} onClick={() => store.getState().openList()}>
            <BackIcon size={22} />
          </button>
          <div className={s.titles}>
            <h1 className={s.title}>{t.title}</h1>
            <button type="button" className={s.subtitle} onClick={() => setPanel("names")}>
              {format(t.subtitle, { name: session.name })}
            </button>
          </div>
        </div>
        <button type="button" className={s.shareButton} aria-label={t.share} onClick={() => setPanel("share")}>
          <ShareIcon size={20} />
        </button>
      </header>

      <PlayerCards session={session} selector={showEntry ? draft.selector : null} onEdit={() => setPanel("names")} />

      {showEntry ? (
        <Entry session={session} draft={draft} onPickSelector={() => setPanel("selector")} />
      ) : (
        <GameOver session={session} onShare={() => setPanel("share")} />
      )}

      {notice && (
        <p className={s.notice} role="status">
          {notice}
        </p>
      )}

      <HandTable session={session} editIndex={draft.editIndex} />

      {panel === "share" && <ShareSheet input={shareInput} onClose={() => setPanel(null)} />}
      {panel === "names" && <NamesSheet session={session} onClose={() => setPanel(null)} />}
      {panel === "selector" && <SelectorSheet session={session} selector={draft.selector} onClose={() => setPanel(null)} />}
    </main>
  );
}
