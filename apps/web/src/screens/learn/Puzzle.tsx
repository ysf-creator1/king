import type { CardId } from "@king/engine";
import { useState } from "react";
import { ScreenHeader, formStyles as f } from "../../components/Form";
import { InlineCard, RichText } from "../../components/RichText";
import { useGame, useGameStore } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { PUZZLES, puzzleById } from "../../learn/content";
import { bestCards, gradeOf, parseInline } from "../../learn/model";
import { LearnScene } from "./LearnScene";
import s from "./Learn.module.css";

const t = strings.learn;

/** Bir bulmaca: kart seçilir, derecesi ve açıklaması gösterilir (SPEC §5). */
export function Puzzle() {
  const store = useGameStore();
  const id = useGame((st) => st.learnId);
  const puzzle = puzzleById(id ?? "") ?? PUZZLES[0]!;
  const [answer, setAnswer] = useState<CardId | null>(null);
  const actions = store.getState();
  const grade = answer === null ? null : gradeOf(puzzle, answer);
  const next = PUZZLES[PUZZLES.indexOf(puzzle) + 1];
  const note = answer === null ? undefined : puzzle.notes?.[answer];

  return (
    <main className={f.screen}>
      <ScreenHeader title={puzzle.title} subtitle={`${strings.contracts[puzzle.scene.contract]} · ${format(t.level, { n: puzzle.level })}`} onBack={actions.closeScreen} />
      <p className={s.text}>
        <RichText segments={parseInline(puzzle.prompt)} />
      </p>

      <LearnScene
        key={`${puzzle.id}-${answer === null ? "open" : "done"}`}
        scene={puzzle.scene}
        played={answer}
        onPlay={(card) => {
          setAnswer(card);
          actions.recordPuzzle(puzzle.id, gradeOf(puzzle, card));
        }}
      />

      {grade !== null && (
        <div className={[s.feedback, grade === "bad" ? s.bad : grade === "good" ? s.okay : s.good].join(" ")} role="status">
          <strong className={s.gradeTitle}>{t.grades[grade]}</strong>
          {note && (
            <span>
              <RichText segments={parseInline(note)} />
            </span>
          )}
          {grade !== "best" && (
            <span>
              {t.bestWas.split("{cards}")[0]}
              {bestCards(puzzle).map((c) => (
                <InlineCard key={c} card={c} />
              ))}
            </span>
          )}
          <span>
            <RichText segments={parseInline(puzzle.explanation)} />
          </span>
        </div>
      )}

      {grade !== null && (
        <div className={[f.footer, s.buttons].join(" ")}>
          <button type="button" className={[f.secondary, s.wide].join(" ")} onClick={() => setAnswer(null)}>
            {t.retry}
          </button>
          {next && (
            <button
              type="button"
              className={f.primary}
              onClick={() => {
                setAnswer(null);
                actions.openPuzzle(next.id);
              }}
            >
              {t.nextPuzzle}
            </button>
          )}
        </div>
      )}
    </main>
  );
}
