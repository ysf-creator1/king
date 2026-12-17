/**
 * Koç açık mı. Kapalı (17.12.2026, kullanıcı kararı): öneriler güven vermiyordu. Kapalıyken öneri,
 * Neden? paneli, hamle değerlendirmesi ve el analizi görünmez, koç hiç hesaplanmaz; açık bilgiye
 * dayanan yardımcılar kalır. Koçu geri açmak için yalnız bunu değiştir (SPEC §5).
 */
export const COACH_ENABLED: boolean = false;

/**
 * Yardımcılar (eski adıyla eğitici mod) ayarları (SPEC §5, tasarım 07). localStorage'da (`king.training`), bütün oyunlar için.
 * Seviye yalnız desteklerin varsayılanlarını belirler; destekler tek tek açılıp kapanır.
 */
export type TrainingLevel = "beginner" | "developing" | "master";
export const TRAINING_LEVELS: readonly TrainingLevel[] = ["beginner", "developing", "master"];

/** Öneri ne zaman görünsün: Hemen · Sorunca · El bitince. */
export type AdviceTiming = "immediate" | "onRequest" | "handEnd";
export const ADVICE_TIMINGS: readonly AdviceTiming[] = ["immediate", "onRequest", "handEnd"];

/** Çalışma türü. Kural turu ve Bulmacalar M6'da gelir. */
export type StudyType = "guided" | "analysis";

/** Kart takibinde çıkan kartlar soluk mu, canlı mı. */
export type TrackerMode = "dimPlayed" | "livePlayed";

export interface Supports {
  /** 1. Önerilen kart ve nedeni. */
  readonly suggestion: boolean;
  /** 2. Oynanamaz kartları soluklaştır. */
  readonly dimIllegal: boolean;
  /** 3. 52 kart takip paneli. */
  readonly tracker: boolean;
  /** 4. Renk bitti göstergesi (plakalarda). */
  readonly voids: boolean;
  /** 5. Kalan ceza sayacı. */
  readonly penaltyCounter: boolean;
  /** 6. Hamle değerlendirmesi (her hamleden sonra). */
  readonly moveRating: boolean;
  /** 7. Geri al. */
  readonly undo: boolean;
}

export const SUPPORT_KEYS: readonly (keyof Supports)[] = [
  "suggestion",
  "dimIllegal",
  "tracker",
  "voids",
  "penaltyCounter",
  "moveRating",
  "undo",
];

/** Koçun hesabına dayanan destekler; koç kapalıyken listede yok ve hep kapalı. */
const COACH_SUPPORTS: readonly (keyof Supports)[] = ["suggestion", "moveRating"];

/** Ekranda listelenecek destekler. */
export function visibleSupports(coachEnabled: boolean): readonly (keyof Supports)[] {
  return coachEnabled ? SUPPORT_KEYS : SUPPORT_KEYS.filter((k) => !COACH_SUPPORTS.includes(k));
}

export interface TrainingSettings {
  readonly supports: Supports;
  readonly timing: AdviceTiming;
  readonly study: StudyType;
  readonly trackerMode: TrackerMode;
}

const ALL_OFF: Supports = {
  suggestion: false,
  dimIllegal: false,
  tracker: false,
  voids: false,
  penaltyCounter: false,
  moveRating: false,
  undo: false,
};

/** Seviyelerin varsayılanları (SPEC §5; Başlangıç tasarım 07'deki gibi). */
export const PRESETS: Readonly<Record<TrainingLevel, { readonly supports: Supports; readonly timing: AdviceTiming }>> = {
  beginner: {
    supports: { ...ALL_OFF, suggestion: true, dimIllegal: true, tracker: true, voids: true, penaltyCounter: true },
    timing: "immediate",
  },
  developing: {
    supports: { ...ALL_OFF, suggestion: true, dimIllegal: true, tracker: true, voids: true, penaltyCounter: true, moveRating: true },
    timing: "onRequest",
  },
  master: {
    supports: { ...ALL_OFF, tracker: true },
    timing: "handEnd",
  },
};

export const DEFAULT_TRAINING: TrainingSettings = {
  ...PRESETS.beginner,
  study: "guided",
  trackerMode: "dimPlayed",
};

/** Ayarların uyduğu seviye; destekler elle değiştirildiyse null ("Özel"). */
/** Bütün destekler kapalı (çevrimiçi masa: arkadaşlarla oyunda koç yok). */
export const TRAINING_OFF: TrainingSettings = {
  ...DEFAULT_TRAINING,
  supports: {
    suggestion: false,
    dimIllegal: false,
    tracker: false,
    voids: false,
    penaltyCounter: false,
    moveRating: false,
    undo: false,
  },
};

export function matchingLevel(settings: TrainingSettings): TrainingLevel | null {
  return (
    TRAINING_LEVELS.find((level) => {
      const preset = PRESETS[level];
      return preset.timing === settings.timing && SUPPORT_KEYS.every((k) => preset.supports[k] === settings.supports[k]);
    }) ?? null
  );
}

export function withLevel(settings: TrainingSettings, level: TrainingLevel): TrainingSettings {
  return { ...settings, ...PRESETS[level] };
}

/** Koça dayanan destekler kapalı, el analizi yok (eski kayıtta açık olsalar da). */
export function withoutCoach(settings: TrainingSettings): TrainingSettings {
  return { ...settings, study: "guided", supports: { ...settings.supports, suggestion: false, moveRating: false } };
}

export function activeSupportCount(settings: TrainingSettings): number {
  return SUPPORT_KEYS.filter((k) => settings.supports[k]).length;
}

/** En az bir destek açık mı. Hepsi kapalıyken koç açık olsa da hesaplanmaz, el analizi yok. */
export function trainingActive(settings: TrainingSettings): boolean {
  return activeSupportCount(settings) > 0;
}

/** Oyun sırasında öneri balonu gösterilebilir mi. */
export function liveSuggestions(settings: TrainingSettings): boolean {
  return settings.supports.suggestion && settings.timing !== "handEnd";
}

const KEY = "king.training";

export function loadTraining(storage: Storage | undefined = globalThis.localStorage): TrainingSettings {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return DEFAULT_TRAINING;
    const parsed = JSON.parse(raw) as Partial<TrainingSettings> & { supports?: Partial<Supports> };
    const supports = { ...DEFAULT_TRAINING.supports };
    for (const k of SUPPORT_KEYS) {
      const v = parsed.supports?.[k];
      if (typeof v === "boolean") (supports as Record<keyof Supports, boolean>)[k] = v;
    }
    return {
      supports,
      timing: ADVICE_TIMINGS.includes(parsed.timing as AdviceTiming) ? (parsed.timing as AdviceTiming) : DEFAULT_TRAINING.timing,
      study: parsed.study === "analysis" ? "analysis" : "guided",
      trackerMode: parsed.trackerMode === "livePlayed" ? "livePlayed" : "dimPlayed",
    };
  } catch {
    return DEFAULT_TRAINING;
  }
}

export function saveTraining(settings: TrainingSettings, storage: Storage | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Depolama kapalıysa ayar yalnız bu oturumda geçerli kalır.
  }
}
