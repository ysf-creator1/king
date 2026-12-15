import { CLASSIC_RULES, DEFAULT_SCORES } from "@king/engine";
import { describe, expect, it } from "vitest";
import {
  CLASSIC_PROFILE_ID,
  EMPTY_PROFILES,
  MAX_PROFILES,
  canCreate,
  classicProfile,
  createProfile,
  deleteProfile,
  differingKeys,
  gameTotal,
  normalizeProfiles,
  renameProfile,
  selectProfile,
  updateRules,
} from "./ruleProfiles";

const names = { classic: "Klasik King", copy: "Bizim masa" };

describe("masa kuralları profilleri", () => {
  it("Klasik King değişmez: değişiklik 'Bizim masa' kopyasına yazılır ve kopya seçilir", () => {
    const { profiles, id } = updateRules(EMPTY_PROFILES, CLASSIC_PROFILE_ID, { penaltyMustOvertake: true }, names);
    expect(id).not.toBe(CLASSIC_PROFILE_ID);
    expect(profiles.selectedId).toBe(id);
    expect(profiles.custom).toHaveLength(1);
    expect(profiles.custom[0]).toMatchObject({ name: "Bizim masa", rules: { ...CLASSIC_RULES, penaltyMustOvertake: true } });
    expect(CLASSIC_RULES.penaltyMustOvertake).toBe(false);
    // İkinci kopya farklı ad alır.
    const again = updateRules(profiles, CLASSIC_PROFILE_ID, { trumpMustRuff: false }, names);
    expect(again.profiles.custom.map((p) => p.name)).toEqual(["Bizim masa", "Bizim masa 2"]);
  });

  it("geçersiz değişiklik uygulanmaz", () => {
    const { profiles, id } = updateRules(EMPTY_PROFILES, CLASSIC_PROFILE_ID, { maxPerPenalty: 3 }, names);
    const bad = updateRules(profiles, id, { maxPerPenalty: 1 }, names);
    expect(bad.profiles.custom[0]!.rules.maxPerPenalty).toBe(3);
    const badScore = updateRules(profiles, id, { scores: { ...DEFAULT_SCORES, kupa: 30 } }, names);
    expect(badScore.profiles.custom[0]!.rules.scores.kupa).toBe(-30);
  });

  it("ad değiştirme, silme, seçme", () => {
    const { profiles, id } = createProfile(EMPTY_PROFILES, classicProfile("Klasik King"), "Bizim masa");
    expect(renameProfile(profiles, id, "  Cuma akşamı  ").custom[0]!.name).toBe("Cuma akşamı");
    expect(renameProfile(profiles, id, "   ").custom[0]!.name).toBe("Bizim masa");
    expect(selectProfile(profiles, "yok").selectedId).toBe(id);
    const deleted = deleteProfile(profiles, id);
    expect(deleted.custom).toHaveLength(0);
    expect(deleted.selectedId).toBe(CLASSIC_PROFILE_ID);
  });

  it("profil sayısı sınırlı", () => {
    let p = EMPTY_PROFILES;
    for (let i = 0; i < MAX_PROFILES + 2; i++) p = createProfile(p, classicProfile("K"), `P${i}`).profiles;
    expect(p.custom).toHaveLength(MAX_PROFILES);
    expect(canCreate(p)).toBe(false);
  });

  it("kayıttan okurken bozuk profiller atılır, eksik alanlar Klasik'ten tamamlanır", () => {
    const loaded = normalizeProfiles({
      selectedId: "p2",
      custom: [
        { id: "p1", name: "Eski", rules: { penaltyMustOvertake: true } },
        { id: "p2", name: "Bozuk", rules: { maxPerPenalty: 0 } },
        { id: "classic", name: "Sahte", rules: {} },
        "çöp",
      ],
    });
    expect(loaded.custom.map((p) => p.id)).toEqual(["p1"]);
    expect(loaded.custom[0]!.rules).toEqual({ ...CLASSIC_RULES, penaltyMustOvertake: true });
    expect(loaded.selectedId).toBe(CLASSIC_PROFILE_ID);
  });

  it("oyun sonu toplamı: Klasik 0; puan değişince yeni toplam; 2'den fazla ceza seçilebiliyorsa değişken", () => {
    expect(gameTotal(CLASSIC_RULES)).toBe(0);
    expect(gameTotal({ ...CLASSIC_RULES, selectionMode: "naturel" })).toBe(0);
    expect(gameTotal({ ...CLASSIC_RULES, scores: { ...DEFAULT_SCORES, kupa: -40 } })).toBe(-260);
    expect(gameTotal({ ...CLASSIC_RULES, maxPerPenalty: 3 })).toBeNull();
    expect(differingKeys(CLASSIC_RULES)).toEqual([]);
    expect(differingKeys({ ...CLASSIC_RULES, maxPerPenalty: 3 })).toEqual(["maxPerPenalty"]);
  });
});
