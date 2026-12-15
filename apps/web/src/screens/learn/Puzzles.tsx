import { ContractIcon } from "../../components/ContractIcon";
import { ScreenHeader, formStyles as f } from "../../components/Form";
import { ChevronIcon } from "../../components/icons";
import { useGame, useGameStore } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { PUZZLES } from "../../learn/content";
import s from "./Learn.module.css";

const t = strings.learn;

/** Bulmacalar: liste, zorluk ve en iyi sonuç. */
export function Puzzles() {
  const store = useGameStore();
  const progress = useGame((st) => st.learnProgress);
  const { closeScreen, openPuzzle } = store.getState();
  const solved = PUZZLES.filter((p) => progress.puzzles[p.id] !== undefined).length;

  return (
    <main className={f.screen}>
      <ScreenHeader title={t.puzzlesTitle} subtitle={t.puzzlesSubtitle} onBack={closeScreen} />
      <p className={f.hint}>{format(t.solvedCount, { n: solved, total: PUZZLES.length })}</p>
      <ul className={s.items}>
        {PUZZLES.map((p) => {
          const grade = progress.puzzles[p.id];
          return (
            <li key={p.id}>
              <button type="button" className={s.item} onClick={() => openPuzzle(p.id)}>
                <span className={s.itemIcon}>
                  <ContractIcon contract={p.scene.contract} trump={p.scene.trump ?? null} size={36} />
                </span>
                <span className={f.rowText}>
                  <span className={f.rowName}>{p.title}</span>
                  <span className={f.rowHint}>
                    {strings.contracts[p.scene.contract]} · {t.levels[p.level - 1]}
                  </span>
                </span>
                {grade && <span className={[s.gradeBadge, s[grade]].join(" ")}>{t.gradeShort[grade]}</span>}
                <ChevronIcon size={18} />
              </button>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
