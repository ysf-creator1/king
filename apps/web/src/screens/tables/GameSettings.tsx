import { GAME_MODULES, levelsOf, type PlayLevel, multiPicked, multiValue, type ModuleId, type RuleField, type Rules } from "@king/games";
import { MultiRow, NumberRow, ScreenHeader, Segmented, SwitchRow, ValueRow, formStyles as f } from "../../components/Form";
import { useGame, useGameStore } from "../../game/useGame";
import { gameInfo } from "../../games/catalog";
import { format, strings } from "../../i18n";
import { isModuleId, moduleOf } from "../../tables/store";
import { useTables, useTablesStore } from "../../tables/useTables";
import { TavlaLook, hasTavlaLook } from "./tavla/TavlaLook";
import { fieldText, optionText } from "./fieldText";

const t = strings.tables;

/** Masa ayarları (yeni oyunlar): bilgisayarın seviyesi, kişi sayısı ve oyunun kuralları. */
export function GameSettings() {
  const store = useGameStore();
  const game = useGame((st) => st.gameId);
  // Çevrimiçi oda kurarken yalnız kurallar: seviye ve kişi sayısı orada ayrıca seçilir.
  const online = useGame((st) => st.screenStack.at(-1) === "online");
  return isModuleId(game) ? <ModuleSettings game={game} online={online} onBack={() => store.getState().closeScreen()} /> : null;
}

/** Çoklu seçim satırı (ör. kelime kategorileri). */
function MultiField({ game, field, value, onChange }: { game: ModuleId; field: Extract<RuleField, { kind: "multi" }>; value: unknown; onChange(next: string): void }) {
  const text = fieldText(game, field.key);
  const picked = multiPicked(value);
  return (
    <MultiRow
      name={text.name}
      {...(text.hint === undefined ? {} : { hint: text.hint })}
      options={field.options}
      picked={picked}
      allText={optionText(text, "all")}
      countText={format(t.multiCount, { n: picked.length })}
      doneText={t.numberDone}
      labelOf={(o) => optionText(text, o)}
      onChange={(next) => onChange(multiValue(field.options, next))}
    />
  );
}

/**
 * Oyunun türü (tekli, eşli, koz maça): oyuncunun ayrı oyun diye bildiği tek seçim. Oyna'nın üstünde durur;
 * kimse masa ayarlarına girmek zorunda kalmaz. Yalnız arayüz bilgisidir, oyunun kural sürümünü değiştirmez.
 */
const TYPE_FIELDS: Partial<Record<ModuleId, string>> = { batak: "mode", perisan: "mode", yuzBir: "partners" };
export const hasTypeField = (game: ModuleId): boolean => game in TYPE_FIELDS;

const typeLabel = (game: ModuleId, value: unknown): string => (strings.gameTypes as Record<string, Record<string, string>>)[game]?.[String(value)] ?? String(value);

/** Oyna'nın altındaki özet: "Eşli · 10 el · Zor". Türü olmayan oyunda null. */
export function playSummary(game: ModuleId, options: { readonly rules: Rules; readonly level: PlayLevel }): string | null {
  const key = TYPE_FIELDS[game];
  if (key === undefined) return null;
  return [typeLabel(game, options.rules[key]), optionText(fieldText(game, "rounds"), options.rules.rounds as number), strings.difficulty[options.level]].join(" · ");
}

/** Kural değişikliği; bir seçeneğin getirdiği olağan değerlerle (eşli → ihale 8'den) birlikte. */
function useSetRule(game: ModuleId): (key: string, value: boolean | string | number) => void {
  const tables = useTablesStore();
  return (key, value) => {
    const field = moduleOf(game).fields.find((f) => f.key === key);
    const implied = field?.kind === "choice" ? field.implies?.[String(value)] : undefined;
    tables.getState().setOptions(game, { rules: { ...tables.getState().options[game].rules, ...implied, [key]: value } as Rules });
  };
}

function TypeField({ game, name }: { game: ModuleId; name: string }) {
  const value = useTables((st) => st.options[game].rules[name]);
  const setRule = useSetRule(game);
  const field = moduleOf(game).fields.find((f) => f.key === name)!;
  const values = field.kind === "choice" ? field.options : [false, true];
  return (
    <Segmented id={`type-${name}`} label={t.gameType} options={values.map(String)} value={String(value)} labelOf={(v) => typeLabel(game, v)} onChange={(v) => setRule(name, values.find((o) => String(o) === v)!)} />
  );
}

/** Masa ayarlarına girmeden seçilenler (oyunun türü, `quick` alanlar): oyun sayfasında ve oda kurarken. */
export function QuickFields({ game }: { game: ModuleId }) {
  const tables = useTablesStore();
  const options = useTables((st) => st.options[game]);
  const type = TYPE_FIELDS[game];
  if (type !== undefined) return <TypeField game={game} name={type} />;
  return moduleOf(game).fields.map((field) => {
    if (field.kind === "multi" && field.quick)
      return <MultiField key={field.key} game={game} field={field} value={options.rules[field.key]} onChange={(v) => tables.getState().setOptions(game, { rules: { ...options.rules, [field.key]: v } })} />;
    if (field.kind !== "choice" || !field.quick) return null;
    const text = fieldText(game, field.key);
    return (
      <Segmented
        key={field.key}
        id={`quick-${field.key}`}
        label={text.name}
        options={field.options.map(String)}
        value={String(options.rules[field.key])}
        labelOf={String}
        ariaLabelOf={(v) => optionText(text, v)}
        onChange={(v) => tables.getState().setOptions(game, { rules: { ...options.rules, [field.key]: field.options.find((o) => String(o) === v)! } })}
      />
    );
  });
}

/** Kaç kişi: kişi sayısı seçilebilen oyunlarda. */
export function PlayersField({ game }: { game: ModuleId }) {
  const tables = useTablesStore();
  const players = useTables((st) => st.options[game].players);
  return (
    <Segmented
      id="players"
      label={t.players}
      options={[...moduleOf(game).seats].sort().map(String)}
      value={String(players)}
      labelOf={(n) => format(strings.gameMenu.players, { n })}
      onChange={(n) => tables.getState().setOptions(game, { players: Number(n) })}
    />
  );
}

/** Oyunun kuralları (Masa ayarları ve davetten önceki panel). `withoutQuick`: `QuickFields` ayrıca gösteriliyorsa. */
export function RuleFields({ game, withoutQuick = false }: { game: ModuleId; withoutQuick?: boolean }) {
  const options = useTables((st) => st.options[game]);
  const { fields } = moduleOf(game);
  const setRule = useSetRule(game);
  return fields.map((field) => {
    if (field.shown && !field.shown(options.rules as never)) return null;
    if (withoutQuick && field.key === TYPE_FIELDS[game]) return null;
    if (withoutQuick && (field.kind === "choice" || field.kind === "multi") && field.quick) return null;
    const text = fieldText(game, field.key);
    const hint = text.hint === undefined ? {} : { hint: text.hint };
    if (field.kind === "number")
      return (
        <NumberRow
          key={field.key}
          name={text.name}
          {...hint}
          presets={field.presets ?? []}
          min={field.min}
          max={field.max}
          value={options.rules[field.key] as number}
          labelOf={(v) => optionText(text, v)}
          text={{
            other: format(t.numberOther, {
              min: field.min,
              max: field.max,
            }),
            less: t.numberLess,
            more: t.numberMore,
            done: t.numberDone,
          }}
          onChange={(v) => setRule(field.key, v)}
        />
      );
    if (field.kind === "multi") return <MultiField key={field.key} game={game} field={field} value={options.rules[field.key]} onChange={(v) => setRule(field.key, v)} />;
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
  });
}

function ModuleSettings({ game, online, onBack }: { game: ModuleId; online: boolean; onBack(): void }) {
  const tables = useTablesStore();
  const options = useTables((st) => st.options[game]);
  const { seats } = moduleOf(game);
  const { setOptions } = tables.getState();
  return (
    <main className={f.screen}>
      <ScreenHeader title={strings.gameMenu.tableSettings} subtitle={strings.games[game].name} onBack={onBack} />
      <p className={f.rowHint}>{t.settingsNote}</p>
      {!online && (
        <ul className={f.list}>
          {!gameInfo(game).chance && (
            <Segmented id="level" label={t.level} options={levelsOf(GAME_MODULES[game])} value={options.level} labelOf={(l) => strings.difficulty[l]} onChange={(level) => setOptions(game, { level })} />
          )}
          {seats.length > 1 && <PlayersField game={game} />}
        </ul>
      )}
      <h2 className={f.section}>{t.rulesSection}</h2>
      <ul className={f.list}>
        <RuleFields game={game} />
      </ul>
      {!online && hasTavlaLook(game) && <TavlaLook />}
    </main>
  );
}
