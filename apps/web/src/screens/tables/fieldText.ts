import { multiPicked, type ModuleId, type Rules } from "@king/games";
import { format, strings } from "../../i18n";
import { moduleOf } from "../../tables/store";

export interface FieldText {
  readonly name: string;
  readonly hint?: string;
  /** Seçenek metni: "{n}" yerine değer gelir ya da değer başına ayrı metin. */
  readonly option?: string;
  readonly options?: Readonly<Record<string, string>>;
}

export function fieldText(game: ModuleId, key: string): FieldText {
  return (strings.gameFields[game] as Readonly<Record<string, FieldText>>)[key] ?? { name: key };
}

export const optionText = (text: FieldText, value: string | number) => text.options?.[String(value)] ?? format(text.option ?? "{n}", { n: value });

/** `multi` ayarın metni: "Hepsi" ya da "Hayvanlar, Doğa". */
export function multiText(text: FieldText, value: unknown): string {
  const picked = multiPicked(value);
  return picked.length === 0 ? optionText(text, "all") : picked.map((o) => optionText(text, o)).join(", ");
}

/** Oda ekranında hep yazılan ayarlar (`quick`): "10 kelime", "Kategoriler: Hepsi". */
export function quickRules(game: ModuleId, rules: Rules): string[] {
  return moduleOf(game).fields.flatMap((field) => {
    const text = fieldText(game, field.key);
    if (field.kind === "multi" && field.quick) return [`${text.name}: ${multiText(text, rules[field.key])}`];
    return field.kind === "choice" && field.quick ? [optionText(text, rules[field.key] as string | number)] : [];
  });
}

/** Varsayılandan farklı masa ayarları: "Gösterge: kapalı". */
export function changedRules(game: ModuleId, rules: Rules): string[] {
  return moduleOf(game).fields.flatMap((field) => {
    const value = rules[field.key];
    if (value === undefined || value === field.fallback) return [];
    const text = fieldText(game, field.key);
    if ((field.kind === "choice" || field.kind === "multi") && field.quick) return [];
    if (field.kind === "multi") return [`${text.name}: ${multiText(text, value)}`];
    return [`${text.name}: ${typeof value === "boolean" ? (value ? strings.tables.ruleOn : strings.tables.ruleOff) : optionText(text, value)}`];
  });
}
