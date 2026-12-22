import { AVAILABLE_DIFFICULTIES, DIFFICULTIES, type Difficulty } from "@king/ai";
import type { SelectionMode } from "@king/engine";
import { useState } from "react";
import { BackIcon, ShieldIcon } from "../components/icons";
import { selectedProfile } from "../game/ruleProfiles";
import type { OpponentLevels } from "../game/store";
import { activeSupportCount } from "../game/training";
import { useGame, useGameStore } from "../game/useGame";
import { format, strings } from "../i18n";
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

/** Masa ayarları ve yeni oyun (design/screens/02-yeni-oyun-zorluk.png). */
export function NewGame() {
  const store = useGameStore();
  const hasSave = useGame((st) => st.saved !== null);
  const supportCount = useGame((st) => activeSupportCount(st.training));
  const profile = selectedProfile(
    useGame((st) => st.ruleProfiles),
    strings.rules.classicName,
  );
  // Seçim düzeni profilden gelir; bu oyun için burada değiştirilebilir.
  const [mode, setMode] = useState<SelectionMode>(profile.rules.selectionMode);
  const [levels, setLevels] = useState<OpponentLevels>(store.getState().levels);
  const [perOpponent, setPerOpponent] = useState(false);
  const mixed = levels.some((l) => l !== levels[0]);
  const setOpponent = (index: number, level: Difficulty) =>
    setLevels((prev) => prev.map((l, i) => (i === index ? level : l)) as unknown as OpponentLevels);

  return (
    <main className={s.screen}>
      <header className={s.header}>
        <button type="button" className={s.back} aria-label={strings.app.back} onClick={() => store.getState().closeScreen()}>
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

      {/* Başlat düğmesi üstte: telefonda aşağı kaydırmadan görünsün. */}
      <div className={s.footer}>
        {hasSave && <p className={s.warning}>{t.replaceWarning}</p>}
        <button type="button" className={s.start} onClick={() => store.getState().startGame({ selectionMode: mode, levels })}>
          {t.start}
        </button>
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
              aria-checked={!mixed && levels[0] === d}
              disabled={!available}
              className={[s.level, !mixed && levels[0] === d ? s.levelOn : ""].join(" ")}
              onClick={() => setLevels([d, d, d])}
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

      <button type="button" className={s.perToggle} aria-expanded={perOpponent} onClick={() => setPerOpponent((v) => !v)}>
        <span>{t.perOpponent}</span>
        <span className={perOpponent ? s.chevronOpen : s.chevron} aria-hidden="true" />
      </button>
      {mixed && !perOpponent && <p className={s.mixed}>{t.mixedLevels}</p>}
      {perOpponent && (
        <div className={s.opponents}>
          {strings.players.opponents.map((name, i) => {
            const label = format(t.opponentLevel, { name, place: strings.players.places[i]! });
            return (
              <div key={name} className={s.opponent}>
                <span className={s.opponentName}>
                  {name} <span className={s.opponentPlace}>{strings.players.places[i]}</span>
                </span>
                <div className={s.miniSegment} role="radiogroup" aria-label={label}>
                  {DIFFICULTIES.filter((d) => AVAILABLE_DIFFICULTIES.includes(d)).map((d) => (
                    <button
                      key={d}
                      type="button"
                      role="radio"
                      aria-checked={levels[i] === d}
                      aria-label={strings.difficulty[d]}
                      className={levels[i] === d ? s.miniOn : s.mini}
                      onClick={() => setOpponent(i, d)}
                    >
                      {strings.difficulty[`${d}Short`]}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className={s.fair}>
        <ShieldIcon size={20} />
        <span>{t.fairAi}</span>
      </p>

      <div className={s.shortcuts}>
        <button type="button" className={[s.shortcut, s.shortcutButton].join(" ")} onClick={() => store.getState().openScreen("rules")}>
          <span className={s.shortcutTitle}>{t.tableRules} ›</span>
          <span className={s.shortcutValue}>{profile.name}</span>
        </button>
        <button type="button" className={[s.shortcut, s.shortcutButton].join(" ")} onClick={() => store.getState().openTraining()}>
          <span className={s.shortcutTitle}>{t.tutorSupports} ›</span>
          <span className={s.shortcutValue}>{supportCount > 0 ? format(t.tutorSupportsOn, { n: supportCount }) : t.tutorSupportsOff}</span>
        </button>
      </div>

    </main>
  );
}
