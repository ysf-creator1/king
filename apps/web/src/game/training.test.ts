import { describe, expect, it } from "vitest";
import {
  COACH_ENABLED,
  DEFAULT_TRAINING,
  PRESETS,
  SUPPORT_KEYS,
  TRAINING_LEVELS,
  activeSupportCount,
  liveSuggestions,
  loadTraining,
  matchingLevel,
  saveTraining,
  trainingActive,
  visibleSupports,
  withLevel,
  withoutCoach,
} from "./training";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  };
}

describe("eğitici mod ayarları", () => {
  it("varsayılan Başlangıç: öneri hemen, 5 destek açık", () => {
    expect(matchingLevel(DEFAULT_TRAINING)).toBe("beginner");
    expect(activeSupportCount(DEFAULT_TRAINING)).toBe(5);
    expect(DEFAULT_TRAINING.timing).toBe("immediate");
    expect(liveSuggestions(DEFAULT_TRAINING)).toBe(true);
  });

  it.each(TRAINING_LEVELS)("%s seviyesi kendi ön ayarıyla eşleşir", (level) => {
    const s = withLevel(DEFAULT_TRAINING, level);
    expect(matchingLevel(s)).toBe(level);
    expect(s.supports).toEqual(PRESETS[level].supports);
  });

  it("Usta: yalnız kart takibi, öneri el bitince", () => {
    const s = withLevel(DEFAULT_TRAINING, "master");
    expect(activeSupportCount(s)).toBe(1);
    expect(s.supports.tracker).toBe(true);
    expect(liveSuggestions(s)).toBe(false);
  });

  it("bir destek elle değişince seviye 'özel' olur; hepsi kapalıysa eğitici mod kapalıdır", () => {
    const custom = { ...DEFAULT_TRAINING, supports: { ...DEFAULT_TRAINING.supports, undo: true } };
    expect(matchingLevel(custom)).toBeNull();
    const off = {
      ...DEFAULT_TRAINING,
      supports: Object.fromEntries(Object.keys(DEFAULT_TRAINING.supports).map((k) => [k, false])) as unknown as typeof DEFAULT_TRAINING.supports,
    };
    expect(trainingActive(off)).toBe(false);
    expect(liveSuggestions(off)).toBe(false);
  });

  it("koç gizli: öneri ve hamle değerlendirmesi ne listede ne açık; diğerleri olduğu gibi", () => {
    expect(COACH_ENABLED).toBe(false);
    expect(visibleSupports(true)).toEqual(SUPPORT_KEYS);
    expect(visibleSupports(false)).toEqual(["dimIllegal", "tracker", "voids", "penaltyCounter", "undo"]);
    const s = withoutCoach({ ...withLevel(DEFAULT_TRAINING, "developing"), study: "analysis", trackerMode: "livePlayed" });
    expect(s.supports).toEqual({ ...PRESETS.developing.supports, suggestion: false, moveRating: false });
    expect(s.study).toBe("guided");
    expect(s.trackerMode).toBe("livePlayed");
    expect(activeSupportCount(withoutCoach(DEFAULT_TRAINING))).toBe(4);
  });

  it("kaydedilir ve okunur; bozuk kayıtta varsayılan", () => {
    const storage = memoryStorage();
    const s = { ...withLevel(DEFAULT_TRAINING, "developing"), study: "analysis" as const, trackerMode: "livePlayed" as const };
    saveTraining(s, storage);
    expect(loadTraining(storage)).toEqual(s);
    storage.setItem("king.training", "{bozuk");
    expect(loadTraining(storage)).toEqual(DEFAULT_TRAINING);
    storage.setItem("king.training", JSON.stringify({ timing: "x", supports: { undo: "evet", tracker: false } }));
    const partial = loadTraining(storage);
    expect(partial.timing).toBe(DEFAULT_TRAINING.timing);
    expect(partial.supports.undo).toBe(false);
    expect(partial.supports.tracker).toBe(false);
  });
});
