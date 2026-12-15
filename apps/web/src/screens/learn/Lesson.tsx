import type { CardId } from "@king/engine";
import { useState } from "react";
import { ScreenHeader, formStyles as f } from "../../components/Form";
import { RichText } from "../../components/RichText";
import { useGame, useGameStore } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { LESSONS, lessonById } from "../../learn/content";
import { parseInline, taskAccepts, type LessonStep } from "../../learn/model";
import { LearnScene } from "./LearnScene";
import s from "./Learn.module.css";

const t = strings.learn;

function Step({ step, onDone }: { step: LessonStep; onDone(solved: boolean): void }) {
  const [played, setPlayed] = useState<CardId | null>(null);
  const [wrong, setWrong] = useState<CardId | null>(null);
  const task = step.task;
  return (
    <>
      <p className={s.text}>
        <RichText segments={parseInline(step.text)} />
      </p>
      {step.scene && (
        <LearnScene
          scene={step.scene}
          played={played}
          onPlay={(card) => {
            if (!task || taskAccepts(task, card)) {
              setPlayed(card);
              setWrong(null);
              onDone(true);
            } else {
              setWrong(card);
            }
          }}
        />
      )}
      {task && played !== null && (
        <p className={[s.feedback, s.good].join(" ")} role="status">
          <span>
            <RichText segments={parseInline(task.success)} />
          </span>
        </p>
      )}
      {task && played === null && wrong !== null && (
        <p className={[s.feedback, s.bad].join(" ")} role="status">
          <span>
            <RichText segments={parseInline(task.wrong ?? "")} /> {t.tryAgain}
          </span>
        </p>
      )}
    </>
  );
}

/** Bir ders: 3–5 adım; görevli adımda doğru kart oynanınca "Devam" açılır. */
export function Lesson() {
  const store = useGameStore();
  const id = useGame((st) => st.learnId);
  const lesson = lessonById(id ?? "") ?? LESSONS[0]!;
  const [index, setIndex] = useState(0);
  const [solved, setSolved] = useState(false);
  const [finished, setFinished] = useState(false);
  const actions = store.getState();
  const step = lesson.steps[index]!;
  const canGo = !step.task || solved;
  const last = index === lesson.steps.length - 1;
  const nextLesson = LESSONS[LESSONS.indexOf(lesson) + 1];

  const restart = (lessonId: string) => {
    actions.openLesson(lessonId);
    setIndex(0);
    setSolved(false);
    setFinished(false);
  };

  return (
    <main className={f.screen}>
      <ScreenHeader
        title={lesson.title}
        subtitle={finished ? t.done : format(t.stepOf, { n: index + 1, total: lesson.steps.length })}
        onBack={actions.closeScreen}
      />
      <div className={s.progress} aria-hidden="true">
        {lesson.steps.map((_, i) => (
          <span key={i} className={i < index || finished ? s.progressDone : i === index ? s.progressNow : s.progressTodo} />
        ))}
      </div>

      {finished ? (
        <div className={s.finish}>
          <p className={[s.feedback, s.good].join(" ")} role="status">
            {format(t.lessonDone, { title: lesson.title })}
          </p>
          <div className={f.footer}>
            {nextLesson && (
              <button type="button" className={f.primary} onClick={() => restart(nextLesson.id)}>
                {format(t.nextLesson, { title: nextLesson.title })}
              </button>
            )}
            <button type="button" className={[f.secondary, s.wide].join(" ")} onClick={actions.closeScreen}>
              {t.backToList}
            </button>
          </div>
        </div>
      ) : (
        <>
          <Step key={`${lesson.id}-${index}`} step={step} onDone={setSolved} />
          <div className={f.footer}>
            <button
              type="button"
              className={f.primary}
              disabled={!canGo}
              onClick={() => {
                if (last) {
                  actions.completeLesson(lesson.id);
                  setFinished(true);
                } else {
                  setIndex(index + 1);
                  setSolved(false);
                }
              }}
            >
              {last ? t.finish : t.next}
            </button>
          </div>
        </>
      )}
    </main>
  );
}
