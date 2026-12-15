import { BackIcon } from "../components/icons";
import { useGame, useGameStore } from "../game/useGame";
import {
  ADVICE_TIMINGS,
  SUPPORT_KEYS,
  TRAINING_LEVELS,
  matchingLevel,
  withLevel,
  type StudyType,
  type Supports,
} from "../game/training";
import { strings } from "../i18n";
import s from "./Training.module.css";

const t = strings.training;

/** Eğitici mod ayarları (design/screens/07-egitici-mod-ayarlari.png). */
export function Training() {
  const store = useGameStore();
  const training = useGame((st) => st.training);
  const returnTo = useGame((st) => st.returnTo);
  const level = matchingLevel(training);
  const update = store.getState().updateTraining;
  const toggle = (key: keyof Supports) => update({ ...training, supports: { ...training.supports, [key]: !training.supports[key] } });
  const study = (value: StudyType) => update({ ...training, study: value });

  return (
    <main className={s.screen}>
      <header className={s.header}>
        <button type="button" className={s.back} aria-label={strings.app.back} onClick={() => store.getState().closeTraining()}>
          <BackIcon size={22} />
        </button>
        <h1 className={s.title}>{t.title}</h1>
      </header>

      <h2 className={s.section} id="training-level">
        {t.level}
      </h2>
      <div className={s.segment3} role="radiogroup" aria-labelledby="training-level">
        {TRAINING_LEVELS.map((l) => (
          <button key={l} type="button" role="radio" aria-checked={level === l} className={level === l ? s.segOn : s.seg} onClick={() => update(withLevel(training, l))}>
            {t.levels[l]}
          </button>
        ))}
      </div>
      <p className={s.hint}>{t.levelHints[level ?? "custom"]}</p>

      <h2 className={s.section}>{t.study}</h2>
      <div className={s.studies}>
        <button type="button" aria-pressed={training.study === "guided"} className={[s.study, training.study === "guided" ? s.studyOn : ""].join(" ")} onClick={() => study("guided")}>
          <span className={s.studyName}>{t.studies.guided}</span>
          <span className={s.studyHint}>{t.studies.guidedHint}</span>
        </button>
        <button type="button" className={s.study} disabled>
          <span className={s.studyName}>
            {t.studies.rulesTour} <span className={s.soon}>{strings.app.comingSoon}</span>
          </span>
          <span className={s.studyHint}>{t.studies.rulesTourHint}</span>
        </button>
        <button type="button" className={s.study} disabled>
          <span className={s.studyName}>
            {t.studies.puzzles} <span className={s.soon}>{strings.app.comingSoon}</span>
          </span>
          <span className={s.studyHint}>{t.studies.puzzlesHint}</span>
        </button>
        <button
          type="button"
          aria-pressed={training.study === "analysis"}
          className={[s.study, training.study === "analysis" ? s.studyOn : ""].join(" ")}
          onClick={() => study("analysis")}
        >
          <span className={s.studyName}>{t.studies.analysis}</span>
          <span className={s.studyHint}>{t.studies.analysisHint}</span>
        </button>
      </div>

      <h2 className={s.section}>{t.supports}</h2>
      <ul className={s.supports}>
        {SUPPORT_KEYS.map((key) => (
          <li key={key} className={s.support}>
            <span className={s.supportText}>
              <span className={s.supportName} id={`support-${key}`}>
                {t.supportNames[key]}
              </span>
              <span className={s.supportHint}>{t.supportHints[key]}</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={training.supports[key]}
              aria-labelledby={`support-${key}`}
              className={training.supports[key] ? s.switchOn : s.switch}
              onClick={() => toggle(key)}
            >
              <span className={s.knob} />
            </button>
          </li>
        ))}
      </ul>

      <h2 className={s.section} id="training-timing">
        {t.timing}
      </h2>
      <div className={s.segment3} role="radiogroup" aria-labelledby="training-timing">
        {ADVICE_TIMINGS.map((timing) => (
          <button
            key={timing}
            type="button"
            role="radio"
            aria-checked={training.timing === timing}
            disabled={!training.supports.suggestion}
            className={training.timing === timing ? s.segOn : s.seg}
            onClick={() => update({ ...training, timing })}
          >
            {t.timings[timing]}
          </button>
        ))}
      </div>
      <p className={s.hint}>{t.note}</p>

      {returnTo === "menu" && (
        <div className={s.footer}>
          <button type="button" className={s.start} onClick={() => store.getState().goTo("newGame")}>
            {t.play}
          </button>
        </div>
      )}
    </main>
  );
}
