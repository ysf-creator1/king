import { ScreenHeader, formStyles as f } from "../../components/Form";
import { useGame, useGameStore } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { isModuleId } from "../../tables/store";
import { useTables } from "../../tables/useTables";
import s from "./Tables.module.css";

/**
 * Kural satırlarını masa ayarına uydurur: `{anahtar}` ayarın değeriyle dolar; `?anahtar ` ile başlayan satır
 * yalnız o ayar açıksa, `?!anahtar ` ile başlayan yalnız kapalıysa çıkar.
 */
export function ruleLines(lines: readonly string[], rules: Readonly<Record<string, unknown>>): string[] {
  const values: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(rules)) if (typeof value === "number" || typeof value === "string") values[key] = value;
  if (typeof rules.minBid === "number") values.minBidLess = rules.minBid - 1;
  return lines.flatMap((line) => {
    const when = /^\?(!?)(\w+) /.exec(line);
    if (when && Boolean(rules[when[2]!]) === (when[1] === "!")) return [];
    return [format(when ? line.slice(when[0].length) : line, values)];
  });
}

/** Oyunun kuralları: kısa başlıklar, kısa cümleler (docs/kurallar/ ile aynı içerik). */
export function GameRules() {
  const store = useGameStore();
  const game = useGame((st) => st.gameId);
  const options = useTables((st) => (isModuleId(game) ? st.options[game] : null));
  if (!isModuleId(game) || options === null) return null;
  const rules = options.rules as unknown as Readonly<Record<string, unknown>>;
  const sections: readonly { readonly title: string; readonly lines: readonly string[] }[] = strings.gameRules[game];
  return (
    <main className={f.screen}>
      <ScreenHeader title={strings.gameMenu.rules} subtitle={strings.games[game].name} onBack={() => store.getState().closeScreen()} />
      {sections.map((section) => (
        <section key={section.title} className={s.ruleSection}>
          <h2 className={s.ruleTitle}>{section.title}</h2>
          <ul className={s.ruleLines}>
            {ruleLines(section.lines, rules).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
