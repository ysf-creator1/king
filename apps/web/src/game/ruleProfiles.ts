/**
 * Masa kuralları profilleri (docs/KURALLAR.md §7). "Klasik King" yerleşiktir ve değişmez; düzenlenmek
 * istenirse kopyası ("Bizim masa") açılır. Kullanıcı profilleri localStorage'da (`king.ruleProfiles`).
 */
import {
  CLASSIC_RULES,
  CONTRACT_KINDS,
  DEFAULT_SCORES,
  PENALTY_KINDS,
  TRUMPS_PER_PLAYER,
  handTotal,
  validateRules,
  type ContractKind,
  type TableRules,
} from "@king/engine";

export const CLASSIC_PROFILE_ID = "classic";
export const MAX_PROFILES = 12;
export const MAX_PROFILE_NAME = 24;

export interface RuleProfile {
  readonly id: string;
  readonly name: string;
  readonly rules: TableRules;
}

export interface RuleProfiles {
  /** Kullanıcının profilleri (Klasik King hariç), oluşturulma sırasıyla. */
  readonly custom: readonly RuleProfile[];
  /** Yeni oyunda ve yeni hesapta kullanılan profil. */
  readonly selectedId: string;
}

export const EMPTY_PROFILES: RuleProfiles = { custom: [], selectedId: CLASSIC_PROFILE_ID };

const KEY = "king.ruleProfiles";

export function classicProfile(name: string): RuleProfile {
  return { id: CLASSIC_PROFILE_ID, name, rules: CLASSIC_RULES };
}

/** Bilinmeyen alanlar Klasik'ten tamamlanır; geçersiz profil atılır. */
export function normalizeRules(raw: unknown): TableRules | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Partial<TableRules>;
  const rules: TableRules = {
    ...CLASSIC_RULES,
    ...r,
    scores: { ...DEFAULT_SCORES, ...(typeof r.scores === "object" && r.scores !== null ? r.scores : {}) },
  };
  return validateRules(rules).length === 0 && scoresInRange(rules) ? rules : null;
}

/** Puan sınırı: tam sayı; cezalar −MAX_SCORE..0, koz 0..MAX_SCORE. */
export const MAX_SCORE = 9990;

function scoresInRange(rules: TableRules): boolean {
  return CONTRACT_KINDS.every((k) => {
    const v = rules.scores[k];
    return Number.isInteger(v) && (k === "koz" ? v >= 0 && v <= MAX_SCORE : v <= 0 && v >= -MAX_SCORE);
  });
}

export function normalizeProfiles(raw: unknown): RuleProfiles {
  if (typeof raw !== "object" || raw === null) return EMPTY_PROFILES;
  const p = raw as { custom?: unknown; selectedId?: unknown };
  const custom: RuleProfile[] = [];
  for (const item of Array.isArray(p.custom) ? p.custom : []) {
    if (typeof item !== "object" || item === null) continue;
    const { id, name, rules } = item as Partial<RuleProfile>;
    const valid = normalizeRules(rules);
    if (typeof id !== "string" || id === CLASSIC_PROFILE_ID || typeof name !== "string" || !valid) continue;
    if (custom.some((c) => c.id === id) || custom.length >= MAX_PROFILES) continue;
    custom.push({ id, name: name.slice(0, MAX_PROFILE_NAME), rules: valid });
  }
  const selectedId = typeof p.selectedId === "string" && custom.some((c) => c.id === p.selectedId) ? p.selectedId : CLASSIC_PROFILE_ID;
  return { custom, selectedId };
}

export function loadProfiles(storage: Storage | undefined = globalThis.localStorage): RuleProfiles {
  try {
    const raw = storage?.getItem(KEY);
    return raw ? normalizeProfiles(JSON.parse(raw)) : EMPTY_PROFILES;
  } catch {
    return EMPTY_PROFILES;
  }
}

export function saveProfiles(profiles: RuleProfiles, storage: Storage | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(KEY, JSON.stringify(profiles));
  } catch {
    // Depolama kapalıysa profiller yalnız bu oturumda kalır.
  }
}

export function findProfile(profiles: RuleProfiles, id: string, classicName: string): RuleProfile | null {
  if (id === CLASSIC_PROFILE_ID) return classicProfile(classicName);
  return profiles.custom.find((p) => p.id === id) ?? null;
}

export function selectedProfile(profiles: RuleProfiles, classicName: string): RuleProfile {
  return findProfile(profiles, profiles.selectedId, classicName) ?? classicProfile(classicName);
}

/** "Bizim masa", "Bizim masa 2"... ilk boş ad. */
export function uniqueName(profiles: RuleProfiles, base: string, reserved: readonly string[] = []): string {
  const taken = new Set([...profiles.custom.map((p) => p.name), ...reserved]);
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base} ${n}`)) return `${base} ${n}`;
}

function newId(profiles: RuleProfiles): string {
  for (let n = profiles.custom.length + 1; ; n++) {
    const id = `p${n}`;
    if (!profiles.custom.some((p) => p.id === id)) return id;
  }
}

export function canCreate(profiles: RuleProfiles): boolean {
  return profiles.custom.length < MAX_PROFILES;
}

/** Profilin kopyasını oluşturur ve seçer. Sınıra ulaşıldıysa değiştirmez. */
export function createProfile(profiles: RuleProfiles, from: RuleProfile, name: string): { profiles: RuleProfiles; id: string } {
  if (!canCreate(profiles)) return { profiles, id: profiles.selectedId };
  const id = newId(profiles);
  const profile: RuleProfile = { id, name: name.slice(0, MAX_PROFILE_NAME), rules: from.rules };
  return { profiles: { custom: [...profiles.custom, profile], selectedId: id }, id };
}

/**
 * Profilin kurallarını değiştirir. Klasik King değişmez: değişiklik yeni bir kopyaya ("Bizim masa") yazılır,
 * kopya seçilir ve kimliği döner.
 */
export function updateRules(
  profiles: RuleProfiles,
  id: string,
  patch: Partial<TableRules>,
  names: { classic: string; copy: string },
): { profiles: RuleProfiles; id: string } {
  let current = profiles;
  let target = id;
  if (id === CLASSIC_PROFILE_ID) {
    if (!canCreate(profiles)) return { profiles, id };
    const created = createProfile(profiles, classicProfile(names.classic), uniqueName(profiles, names.copy, [names.classic]));
    current = created.profiles;
    target = created.id;
  }
  const custom = current.custom.map((p) => {
    if (p.id !== target) return p;
    const rules = normalizeRules({ ...p.rules, ...patch });
    return rules ? { ...p, rules } : p;
  });
  return { profiles: { ...current, custom }, id: target };
}

export function renameProfile(profiles: RuleProfiles, id: string, name: string): RuleProfiles {
  const clean = name.trim().slice(0, MAX_PROFILE_NAME);
  if (clean === "") return profiles;
  return { ...profiles, custom: profiles.custom.map((p) => (p.id === id ? { ...p, name: clean } : p)) };
}

export function deleteProfile(profiles: RuleProfiles, id: string): RuleProfiles {
  const custom = profiles.custom.filter((p) => p.id !== id);
  return { custom, selectedId: profiles.selectedId === id ? CLASSIC_PROFILE_ID : profiles.selectedId };
}

export function selectProfile(profiles: RuleProfiles, id: string): RuleProfiles {
  return id === CLASSIC_PROFILE_ID || profiles.custom.some((p) => p.id === id) ? { ...profiles, selectedId: id } : profiles;
}

/** Klasik'ten farklı ayarlar (profil listesinde özet için). */
export function differingKeys(rules: TableRules): (keyof TableRules)[] {
  const keys = Object.keys(CLASSIC_RULES) as (keyof TableRules)[];
  return keys.filter((k) => JSON.stringify(rules[k]) !== JSON.stringify(CLASSIC_RULES[k]));
}

/**
 * Bütün parti oynanınca puanların toplamı (tasarım 09 "Toplam"). Varsayılan puanlarla 0.
 * Seçmeli düzende her ceza en çok 2 kez seçilebiliyorsa sayılar sabittir (6 × 2 ceza + 8 koz);
 * daha fazlasına izin veriliyorsa toplam seçimlere göre değişir: `null`.
 */
export function gameTotal(rules: TableRules): number | null {
  const counts = new Map<ContractKind, number>();
  if (rules.selectionMode === "naturel") {
    for (const k of rules.naturelOrder) counts.set(k, (counts.get(k) ?? 0) + 1);
  } else {
    if (rules.maxPerPenalty !== 2) return null;
    for (const k of PENALTY_KINDS) counts.set(k, 2);
    counts.set("koz", 4 * TRUMPS_PER_PLAYER);
  }
  return CONTRACT_KINDS.reduce((sum, k) => sum + (counts.get(k) ?? 0) * handTotal(k, rules), 0);
}
