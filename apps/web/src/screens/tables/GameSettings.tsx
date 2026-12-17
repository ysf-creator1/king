import { LEVELS, type ModuleId, type Rules } from "@king/games";
import { ScreenHeader, Segmented, SwitchRow, ValueRow, formStyles as f } from "../../components/Form";
import { useGame, useGameStore } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { isModuleId, moduleOf } from "../../tables/store";
import { useTables, useTablesStore } from "../../tables/useTables";

const t = strings.tables;

interface FieldText {
  readonly name: string;
  readonly hint?: string;
  /** Seçenek metni: "{n}" yerine değer gelir ya da değer başına ayrı metin. */
  readonly option?: string;
  readonly options?: Readonly<Record<string, string>>;
}

export function fieldText(game: ModuleId, key: string): FieldText {
  return (strings.gameFields[game] as Readonly<Record<string, FieldText>>)[key] ?? { name: key };
}

const optionText = (text: FieldText, value: string | number) => text.options?.[String(value)] ?? format(text.option ?? "{n}", { n: value });

/** Masa ayarları (yeni oyunlar): bilgisayarın seviyesi, kişi sayısı ve oyunun kuralları. */
export function GameSettings() {
  const store = useGameStore();
  const game = useGame((st) => st.gameId);
  return isModuleId(game) ? <ModuleSettings game={game} onBack={() => store.getState().closeScreen()} /> : null;
}

function ModuleSettings({ game, onBack }: { game: ModuleId; onBack(): void }) {
  const tables = useTablesStore();
  const options = useTables((st) => st.options[game]);
  const { seats, fields } = moduleOf(game);
  const { setOptions } = tables.getState();
  const setRule = (key: string, value: boolean | string | number) => setOptions(game, { rules: { ...options.rules, [key]: value } as Rules });
  return (
    <main className={f.screen}>
      <ScreenHeader title={strings.gameMenu.tableSettings} subtitle={strings.games[game].name} onBack={onBack} />
      <p className={f.rowHint}>{t.settingsNote}</p>
      <ul className={f.list}>
        <Segmented id="level" label={t.level} options={LEVELS} value={options.level} labelOf={(l) => strings.difficulty[l]} onChange={(level) => setOptions(game, { level })} />
        {seats.length > 1 && (
          <Segmented
            id="players"
            label={t.players}
            options={[...seats].sort().map(String)}
            value={String(options.players)}
            labelOf={(n) => format(strings.gameMenu.players, { n })}
            onChange={(n) => setOptions(game, { players: Number(n) })}
          />
        )}
      </ul>
      <h2 className={f.section}>{t.rulesSection}</h2>
      <ul className={f.list}>
        {fields.map((field) => {
          const text = fieldText(game, field.key);
          const hint = text.hint === undefined ? {} : { hint: text.hint };
          return field.kind === "toggle" ? (
            <SwitchRow key={field.key} id={field.key} name={text.name} {...hint} checked={options.rules[field.key] as boolean} onChange={(v) => setRule(field.key, v)} />
          ) : (
            <ValueRow
              key={field.key}
              name={text.name}
              {...hint}
              options={field.options}
              value={options.rules[field.key] as string | number}
              labelOf={(v) => optionText(text, v)}
              onChange={(v) => setRule(field.key, v)}
            />
          );
        })}
      </ul>
    </main>
  );
}
