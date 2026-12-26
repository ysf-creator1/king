import { describe, expect, it } from "vitest";
import { LEVELS, defaultRules, multiValue } from "../src/core";
import { type KelimeYarisiState } from "../src/kelimeyarisi/game";
import { lettersKey, lettersOpen, sameLetters, type KelimeYarisiRules } from "../src/kelimeyarisi/view";
import { englishFor, wordRacePuzzles } from "../src/wordrace/bank";
import { wordRaceGame as G } from "../src/wordrace/game";
import { RACE_CATEGORIES, RACE_LEVELS, WORD_RACE_FIELDS } from "../src/wordrace/view";
import { expectNoLeak, playOut } from "./harness";

const PUZZLES = wordRacePuzzles();
const RULES = defaultRules<KelimeYarisiRules>(WORD_RACE_FIELDS);
const live = G.live!;
const puzzle = (s: KelimeYarisiState) => PUZZLES[s.order[s.question]!]!;

describe("Word Race kelimeleri", () => {
  it("en az 9 000 kelime; hepsinin Türkçesi, kategorisi ve seviyesi var", () => {
    expect(PUZZLES.length).toBeGreaterThan(9000);
    expect(new Set(PUZZLES.map((p) => p.answers[0]!)).size).toBe(PUZZLES.length);
    for (const { answers, gap, categories, level, meaning, label } of PUZZLES) {
      const [first, ...others] = answers as [string, ...string[]];
      const size = gap === 0 ? first.length >= 3 && first.length <= 11 : first.length >= 5 && first.length <= 12 && Math.max(gap, first.length - gap) <= 9;
      const known = categories.length > 0 && categories.every((c) => (RACE_CATEGORIES as readonly string[]).includes(c)) && categories.includes(label);
      expect([first, /^[a-z]+$/.test(first), size, known, level in RACE_LEVELS, Boolean(meaning)]).toEqual([first, true, true, true, true, true]);
      for (const o of others) expect([o, sameLetters(first, o)]).toEqual([o, true]);
    }
  });

  it("her seviyede ve kategoride bol kelime var; çocuk kelimeleri kısa", () => {
    // Zamir, edat, bağlaç ve sayılar az sayıda kelimedir.
    const small = ["pronouns", "prepositions", "linking", "time"];
    for (const c of RACE_CATEGORIES) expect([c, PUZZLES.filter((p) => p.categories.includes(c)).length > (small.includes(c) ? 80 : 200)]).toEqual([c, true]);
    RACE_LEVELS.forEach((name, l) => expect([name, PUZZLES.filter((p) => p.level === l).length > 350]).toEqual([name, true]));
    const kids = PUZZLES.filter((p) => p.level === 0);
    expect(kids.map((p) => p.answers[0])).toEqual(expect.arrayContaining(["dog", "apple", "red", "icecream"]));
    expect(kids.reduce((n, p) => n + p.answers[0]!.length, 0) / kids.length).toBeLessThan(5.5);
  });

  it("dil bilgisi kelimeleri var: zamir, edat, bağlaç, zarf, düzensiz fiil", () => {
    const has = (category: string, words: string[]) => {
      const all = PUZZLES.filter((p) => p.categories.includes(category)).map((p) => p.answers[0]);
      expect(words.filter((w) => !all.includes(w))).toEqual([]);
    };
    has("pronouns", ["you", "she", "him", "their", "myself", "this", "these", "who", "how", "where", "which", "some", "any"]);
    has("prepositions", ["with", "from", "for", "under", "between", "nextto", "athome", "becauseof"]);
    has("linking", ["and", "but", "because", "although", "while", "evenif"]);
    has("adverbs", ["very", "always", "never", "quickly", "slowly", "atlast"]);
    has("verbs", ["was", "were", "did", "can", "should", "went", "gone", "bought", "taken", "saw", "left"]);
  });

  it("aynı harflerden iki kelimenin ikisi de sorulur ve ikisi de doğru sayılır", () => {
    for (const [a, b] of [["who", "how"], ["was", "saw"], ["from", "form"]] as const) {
      expect(PUZZLES.find((p) => p.answers[0] === a)!.answers).toContain(b);
      expect(PUZZLES.find((p) => p.answers[0] === b)!.answers).toContain(a);
    }
    for (const p of PUZZLES) expect(p.answers).toEqual(expect.arrayContaining([...englishFor(p.answers[0]!)]));
    for (let seed = 0; seed < 30; seed++) {
      const order = G.create({ ...RULES, words: 20, categories: multiValue(RACE_CATEGORIES, ["pronouns"]) }, 2, seed).order;
      expect(new Set(order.map((k) => lettersKey(PUZZLES[k]!.answers[0]!))).size).toBe(20);
    }
  });

  it("aynı harflerden kurulan kelimeler bulunur", () => {
    expect(englishFor("tca")).toEqual(expect.arrayContaining(["cat", "act"]));
  });
});

describe("Word Race kuralları", () => {
  it("anlam: bulana hemen, öbürüne kelime açılınca", () => {
    let s = G.create(RULES, 2, 3);
    const { answers, meaning } = puzzle(s);
    expect([G.viewFor(s, 0).meaning, G.viewFor(s, 1).meaning]).toEqual([null, null]);
    s = G.apply(live.advance(s, 1000), 0, { type: "guess", word: answers[0]! });
    expect([G.viewFor(s, 0).meaning, G.viewFor(s, 1).meaning]).toEqual([meaning, null]);
    s = G.apply(s, 1, { type: "giveUp" });
    expect(G.viewFor(s, 1)).toMatchObject({ stage: "reveal", meaning });
  });

  it("karışıkta çocuk kelimeleriyle başlar, C1 ile biter; seçilen seviye ve kategoriden çıkmaz", () => {
    for (const words of [5, 10, 15, 20]) {
      const levels = G.create({ ...RULES, words }, 2, words).order.map((k) => PUZZLES[k]!.level);
      expect(levels).toEqual([...levels].sort());
      expect([levels[0], levels.at(-1)]).toEqual([0, 5]);
    }
    for (let seed = 0; seed < 20; seed++) {
      const rules = { ...RULES, categories: multiValue(RACE_CATEGORIES, ["animals", "food"]), level: multiValue(RACE_LEVELS, ["kids", "a2"]) };
      for (const k of G.create(rules, 2, seed).order) {
        expect(PUZZLES[k]!.categories.some((c) => c === "animals" || c === "food")).toBe(true);
        expect([0, 2]).toContain(PUZZLES[k]!.level);
      }
    }
  });

  it("hamle: yalnız İngilizce harfler", () => {
    expect(G.parseMove({ type: "guess", word: "wax" })).toEqual({ type: "guess", word: "wax" });
    for (const word of ["çay", "Cat", "a", "abcdefghijklm", 5]) expect(G.parseMove({ type: "guess", word })).toBeNull();
  });

  it("botlar oyunu bitirir; kelime ve anlamı görüşten okunamaz", () => {
    for (const level of LEVELS) expect(playOut(G, { rules: { ...RULES, words: 5 }, players: 3, seed: 7, levels: [level] }).view.phase).toBe("over");
    const s = G.create(RULES, 3, 9);
    expectNoLeak(G, G.apply(live.advance(s, 21_000), 0, { type: "guess", word: puzzle(s).answers[0]! }), (copy, seat) => {
      copy.rng ^= 0xffff;
      copy.luck = [];
      copy.labels = copy.labels.slice(0, 1);
      copy.hints = copy.hints.slice(0, lettersOpen(copy.letters.length, 21_000));
      copy.order = copy.order.map((k: number, i: number) => (i === copy.question ? k : 0));
      if (seat !== 0) copy.found[0].word = "xxxx";
    });
    const view = JSON.stringify(G.viewFor(s, 1));
    expect(view).not.toContain(`"${puzzle(s).answers[0]}"`);
    expect(view).not.toContain(puzzle(s).meaning);
  });
});
