import { describe, expect, it } from "vitest";
import { strings } from "../i18n";
import { characterByName, characterName } from "./characterNames";
import { CHARACTER_IDS, CHARACTERS, castFor, pickCast } from "./characters";

describe("bot karakterleri", () => {
  it("her seviyede üç karakter, hepsinin adı, lakabı ve açıklaması var", () => {
    for (const level of ["easy", "medium", "hard"] as const) expect(CHARACTER_IDS.filter((id) => CHARACTERS[id].level === level)).toHaveLength(3);
    for (const id of CHARACTER_IDS) {
      const text = strings.characters[id];
      expect(text.name.length).toBeGreaterThan(1);
      expect(text.nick).toContain(text.name);
      expect(text.about.length).toBeGreaterThan(10);
    }
  });

  it("masaya seçilen seviyenin karakterleri oturur, tekrar yok", () => {
    for (let seed = 0; seed < 50; seed++) {
      const cast = castFor(["hard", "hard", "hard"], seed);
      expect(new Set(cast).size).toBe(3);
      expect(cast.every((id) => CHARACTERS[id].level === "hard")).toBe(true);
    }
    const mixed = castFor(["easy", "medium", "hard"], 7);
    expect(mixed.map((id) => CHARACTERS[id].level)).toEqual(["easy", "medium", "hard"]);
  });

  it("aynı tohum aynı masa; farklı tohumlarda karakterler değişir", () => {
    expect(castFor(["medium"], 42)).toEqual(castFor(["medium"], 42));
    const seen = new Set(Array.from({ length: 40 }, (_, seed) => castFor(["easy"], seed)[0]));
    expect(seen.size).toBe(3);
  });

  it("seviyede yeterli karakter yoksa yakın seviyeden tamamlar", () => {
    const cast = pickCast(["easy", "easy", "easy", "easy"], () => 0);
    expect(new Set(cast).size).toBe(4);
    expect(CHARACTERS[cast[3]!].level).toBe("medium");
  });

  it("addan karakter: çevrimiçi '· YZ' eki ve büyük/küçük harf fark etmez", () => {
    expect(characterByName(characterName("hasmet"))?.id).toBe("hasmet");
    expect(characterByName(`${characterName("gul")} · YZ`)?.id).toBe("gul");
    expect(characterByName("GÜL")?.id).toBe("gul");
    expect(characterByName("Ayşe")).toBeNull();
    expect(characterByName(undefined)).toBeNull();
  });

  it("çevrimiçi bot adları karakter adlarıdır", () => {
    expect(strings.online.botNames.map((n) => characterByName(n)?.id)).toEqual(expect.arrayContaining([...CHARACTER_IDS]));
  });
});
