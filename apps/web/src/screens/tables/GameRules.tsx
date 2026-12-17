import { ScreenHeader, formStyles as f } from "../../components/Form";
import { useGame, useGameStore } from "../../game/useGame";
import { strings } from "../../i18n";
import { isModuleId } from "../../tables/store";
import s from "./Tables.module.css";

/** Oyunun kuralları: kısa başlıklar, kısa cümleler (docs/kurallar/ ile aynı içerik). */
export function GameRules() {
  const store = useGameStore();
  const game = useGame((st) => st.gameId);
  if (!isModuleId(game)) return null;
  const sections: readonly { readonly title: string; readonly lines: readonly string[] }[] = strings.gameRules[game];
  return (
    <main className={f.screen}>
      <ScreenHeader title={strings.gameMenu.rules} subtitle={strings.games[game].name} onBack={() => store.getState().closeScreen()} />
      {sections.map((section) => (
        <section key={section.title} className={s.ruleSection}>
          <h2 className={s.ruleTitle}>{section.title}</h2>
          <ul className={s.ruleLines}>
            {section.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
