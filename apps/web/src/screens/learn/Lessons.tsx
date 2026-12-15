import { ContractIcon } from "../../components/ContractIcon";
import { ScreenHeader, formStyles as f } from "../../components/Form";
import { BookIcon, ChevronIcon } from "../../components/icons";
import { useGame, useGameStore } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { LESSONS, PUZZLES } from "../../learn/content";
import s from "./Learn.module.css";

const t = strings.learn;

/** Kural turu: ders listesi (SPEC §5). */
export function Lessons() {
  const store = useGameStore();
  const progress = useGame((st) => st.learnProgress);
  const { closeScreen, openLesson, openScreen } = store.getState();
  const done = LESSONS.filter((l) => progress.lessons.includes(l.id)).length;
  const solved = PUZZLES.filter((p) => progress.puzzles[p.id] !== undefined).length;

  return (
    <main className={f.screen}>
      <ScreenHeader title={t.lessonsTitle} subtitle={t.lessonsSubtitle} onBack={closeScreen} />
      <p className={f.hint}>{format(t.lessonsDone, { n: done, total: LESSONS.length })}</p>
      <ul className={s.items}>
        {LESSONS.map((l) => {
          const finished = progress.lessons.includes(l.id);
          return (
            <li key={l.id}>
              <button type="button" className={s.item} onClick={() => openLesson(l.id)}>
                <span className={s.itemIcon}>
                  {l.contract ? <ContractIcon contract={l.contract} trump={l.contract === "koz" ? "S" : null} size={36} /> : <BookIcon size={22} />}
                </span>
                <span className={f.rowText}>
                  <span className={f.rowName}>{l.title}</span>
                  <span className={f.rowHint}>{l.summary}</span>
                </span>
                {finished && <span className={s.doneBadge}>{t.done}</span>}
                <ChevronIcon size={18} />
              </button>
            </li>
          );
        })}
      </ul>
      <ul className={f.list}>
        <li>
          <button type="button" className={f.rowButton} onClick={() => openScreen("puzzles")}>
            <span className={f.rowText}>
              <span className={f.rowName}>{t.puzzlesTitle}</span>
              <span className={f.rowHint}>
                {t.puzzlesSubtitle} · {format(t.solvedCount, { n: solved, total: PUZZLES.length })}
              </span>
            </span>
            <ChevronIcon size={18} />
          </button>
        </li>
      </ul>
    </main>
  );
}
