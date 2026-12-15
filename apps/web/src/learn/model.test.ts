import { describe, expect, it } from "vitest";
import { LESSONS, PUZZLES } from "./content";
import { parseInline, sceneLegal, scenePlays, validateLesson, validatePuzzle } from "./model";

describe("kural turu ve bulmaca içeriği (motorla denetlenir)", () => {
  it.each(LESSONS.map((l) => [l.id, l] as const))("ders %s tutarlı", (_id, lesson) => {
    expect(validateLesson(lesson)).toEqual([]);
  });

  it.each(PUZZLES.map((p) => [p.id, p] as const))("bulmaca %s tutarlı", (_id, puzzle) => {
    expect(validatePuzzle(puzzle)).toEqual([]);
  });

  it("7 oyun türünün hepsi için ders var; kimlikler tekil", () => {
    const kinds = new Set(LESSONS.map((l) => l.contract).filter(Boolean));
    expect([...kinds].sort()).toEqual(["elAlmaz", "erkek", "kiz", "koz", "kupa", "rifki", "sonIki"]);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    expect(new Set(PUZZLES.map((p) => p.id)).size).toBe(PUZZLES.length);
  });

  it("denetim hataları yakalar", () => {
    const bad = {
      id: "x",
      title: "",
      level: 1,
      scene: { contract: "kiz", trick: ["D13"], hand: ["D12", "D3"] },
      prompt: "",
      grades: { D3: "best" },
      explanation: "{Z9}",
    } as const;
    const problems = validatePuzzle(bad as never);
    expect(problems.some((p) => p.includes("D3 yasal değil"))).toBe(true);
    expect(problems.some((p) => p.includes("en az iki yasal"))).toBe(true);
  });

  it("sahne: koltuklar sondan geriye; yasal kartlar motordan", () => {
    const scene = { contract: "erkek", trick: ["S14"], hand: ["S13", "S4", "D6"] } as const;
    expect(scenePlays(scene)).toEqual([{ seat: 3, card: "S14" }]);
    expect(sceneLegal(scene)).toEqual(["S13"]);
  });

  it("satır içi kart ve renk simgeleri", () => {
    expect(parseInline("Yerde {S10} ve {H} var.")).toEqual(["Yerde ", { card: "S10" }, " ve ", { suit: "H" }, " var."]);
  });
});
