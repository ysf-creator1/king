import { useEffect, useRef, useState } from "react";
import { BackIcon, PlusIcon, TrashIcon } from "../../components/icons";
import { Sheet } from "../../components/Sheet";
import { useGameStore } from "../../game/useGame";
import { format, formatScore, strings } from "../../i18n";
import { handLimit, isFinished, ranking, type CalcSession } from "../../scorekeeper/model";
import { formatDate } from "../../scorekeeper/shareCard";
import { useCalc, useCalcStore } from "../../scorekeeper/useCalc";
import s from "./Calc.module.css";

const t = strings.calc;

function SessionItem({ session, onDelete }: { session: CalcSession; onDelete: () => void }) {
  const store = useCalcStore();
  const date = formatDate(session.createdAt);
  const hint = isFinished(session)
    ? format(t.finishedHint, { date })
    : format(t.sessionHint, { date, hands: session.hands.length, total: handLimit(session) });
  const order = ranking(session);
  return (
    <li className={s.sessionItem}>
      <button type="button" className={s.sessionOpen} onClick={() => store.getState().open(session.id)} aria-label={format(t.open, { name: session.name })}>
        <span className={s.sessionName}>{session.name}</span>
        <span className={s.sessionHint}>{hint}</span>
        {session.hands.length > 0 && (
          <span className={s.sessionTotals}>
            {order.map((r) => `${session.players[r.seat]} ${formatScore(r.total)}`).join(" · ")}
          </span>
        )}
      </button>
      <button type="button" className={s.iconAction} aria-label={`${t.deleteSession}: ${session.name}`} onClick={onDelete}>
        <TrashIcon size={20} />
      </button>
    </li>
  );
}

/** Hesap tut: geçmiş hesaplar, yeni hesap, yedek (SPEC §6, §2). */
export function CalcList() {
  const game = useGameStore();
  const store = useCalcStore();
  const sessions = useCalc((st) => st.sessions);
  const notice = useCalc((st) => st.notice);
  const [deleting, setDeleting] = useState<CalcSession | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => store.getState().clearNotice(), 4000);
    return () => clearTimeout(id);
  }, [notice, store]);

  const exportFile = () => {
    const blob = new Blob([store.getState().exportText()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `king-hesaplar-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    store.getState().importText(await file.text());
    if (fileInput.current) fileInput.current.value = "";
  };

  return (
    <main className={s.screen}>
      <header className={s.header}>
        <div className={s.headLeft}>
          <button type="button" className={s.back} aria-label={strings.app.back} onClick={() => game.getState().closeScreen()}>
            <BackIcon size={22} />
          </button>
          <h1 className={s.title}>{t.title}</h1>
        </div>
      </header>

      <button type="button" className={s.big} onClick={() => store.getState().openSetup()}>
        <PlusIcon size={20} />
        {t.newSession}
      </button>

      {notice && (
        <p className={s.notice} role="status">
          {notice}
        </p>
      )}

      <h2 className={s.section}>{t.history}</h2>
      {sessions.length === 0 ? (
        <p className={s.empty}>{t.empty}</p>
      ) : (
        <ul className={s.sessionList}>
          {sessions.map((session) => (
            <SessionItem key={session.id} session={session} onDelete={() => setDeleting(session)} />
          ))}
        </ul>
      )}

      <div className={s.footer}>
        <div className={s.footerButtons}>
          <button type="button" className={s.outline} disabled={sessions.length === 0} onClick={exportFile}>
            {t.exportData}
          </button>
          <button type="button" className={s.outline} onClick={() => fileInput.current?.click()}>
            {t.importData}
          </button>
          <input
            ref={fileInput}
            className={s.hiddenInput}
            type="file"
            accept="application/json,.json"
            aria-label={t.importData}
            onChange={(e) => void importFile(e.target.files?.[0])}
          />
        </div>
        <p className={s.note}>{t.backupNote}</p>
      </div>

      {deleting && (
        <div className={s.sheetHost}>
          <Sheet fixed title={t.deleteSession} subtitle={format(t.deleteConfirm, { name: deleting.name })} onClose={() => setDeleting(null)}>
            <div className={s.sheetActions}>
              <button type="button" className={s.outline} onClick={() => setDeleting(null)}>
                {t.cancel}
              </button>
              <button
                type="button"
                className={s.dangerButton}
                onClick={() => {
                  store.getState().deleteSession(deleting.id);
                  setDeleting(null);
                }}
              >
                {t.delete}
              </button>
            </div>
          </Sheet>
        </div>
      )}
    </main>
  );
}
