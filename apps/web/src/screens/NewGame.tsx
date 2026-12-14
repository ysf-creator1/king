import { AVAILABLE_DIFFICULTIES, DIFFICULTIES, type Difficulty } from "@king/ai";
import type { SelectionMode } from "@king/engine";
import { useState } from "react";
import { BackIcon, ShieldIcon } from "../components/icons";
import { useGame, useGameStore } from "../game/useGame";
import { strings } from "../i18n";
import s from "./NewGame.module.css";

const t = strings.newGame;

function Dots({ level }: { level: number }) {
  return (
    <span className={s.dots} aria-hidden="true">
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={i <= level ? s.dotOn : s.dot} />
      ))}
    </span>
  );
}

/** Yeni oyun (design/screens/02-yeni-oyun-zorluk.png). */
export function NewGame() {
  const store = useGameStore();
  const hasSave = useGame((st) => st.saved !== null);
  const [mode, setMode] = useState<SelectionMode>("secmeli");
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");

  return (
    <main className={s.screen}>
      <header className={s.header}>
        <button type="button" className={s.back} aria-label={strings.app.back} onClick={() => store.getState().goTo("menu")}>
          <BackIcon size={22} />
        </button>
        <h1 className={s.title}>{t.title}</h1>
      </header>

      <h2 className={s.section} id="mode-label">
        {t.selectionMode}
      </h2>
      <div className={s.segment} role="radiogroup" aria-labelledby="mode-label">
        {(["secmeli", "naturel"] as const).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} className={mode === m ? s.segOn : s.seg} onClick={() => setMode(m)}>
            {t[m]}
          </button>
        ))}
      </div>

      <h2 className={s.section} id="difficulty-label">
        {t.difficulty}
      </h2>
      <div className={s.levels} role="radiogroup" aria-labelledby="difficulty-label">
        {DIFFICULTIES.map((d, i) => {
          const available = AVAILABLE_DIFFICULTIES.includes(d);
          return (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={difficulty === d}
              disabled={!available}
              className={[s.level, difficulty === d ? s.levelOn : ""].join(" ")}
              onClick={() => setDifficulty(d)}
            >
              <span className={s.radio} aria-hidden="true" />
              <span className={s.levelText}>
                <span className={s.levelName}>
                  {strings.difficulty[d]} <Dots level={i + 1} />
                  {!available && <span className={s.soon}>{strings.app.comingSoon}</span>}
                </span>
                <span className={s.levelHint}>{strings.difficulty[`${d}Hint`]}</span>
              </span>
            </button>
          );
        })}
      </div>

      <p className={s.fair}>
        <ShieldIcon size={20} />
        <span>{t.fairAi}</span>
      </p>

      <div className={s.shortcuts}>
        <div className={s.shortcut}>
          <span className={s.shortcutTitle}>{t.tableRules}</span>
          <span className={s.shortcutValue}>{t.tableRulesValue}</span>
        </div>
        <div className={s.shortcut}>
          <span className={s.shortcutTitle}>{t.tutorSupports}</span>
          <span className={s.shortcutValue}>{t.tutorSupportsValue}</span>
        </div>
      </div>

      <div className={s.footer}>
        {hasSave && <p className={s.warning}>{t.replaceWarning}</p>}
        <button type="button" className={s.start} onClick={() => store.getState().startGame({ selectionMode: mode, difficulty })}>
          {t.start}
        </button>
      </div>
    </main>
  );
}
