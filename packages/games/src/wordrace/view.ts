/** Word Race: İngilizce kelime yarışının kategorileri, seviyeleri ve ayarları (docs/kurallar/wordrace.md). */
import { MULTI_ALL, type RuleField } from "../core.js";
import { KELIMEYARISI_FIELDS, type KelimeYarisiRules } from "../kelimeyarisi/view.js";

export const RACE_CATEGORIES = ["animals", "food", "nature", "home", "people", "feelings", "jobs", "school", "tech", "travel", "sports", "arts", "actions", "verbs", "describing", "adverbs", "pronouns", "prepositions", "linking", "society", "time", "countries", "phrases"] as const;
/** Çocuklar, sonra Avrupa dil seviyeleri (CEFR). */
export const RACE_LEVELS = ["kids", "a1", "a2", "b1", "b2", "c1"] as const;

const OPTIONS: Partial<Record<keyof KelimeYarisiRules, readonly string[]>> = { categories: RACE_CATEGORIES, level: RACE_LEVELS };

/** Kelime Yarışı'nın ayarları; yalnız kategoriler ve seviyeler başka. */
export const WORD_RACE_FIELDS: readonly RuleField<KelimeYarisiRules>[] = KELIMEYARISI_FIELDS.map((field) => (field.kind === "multi" ? { ...field, options: OPTIONS[field.key]!, fallback: MULTI_ALL } : field));
