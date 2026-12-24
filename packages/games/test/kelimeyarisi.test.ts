import { describe, expect, it } from "vitest";
import { LEVELS, defaultRules } from "../src/core";
import "../src/words/index";
import { isWord } from "../src/words/dictionary";
import { botTime } from "../src/kelimeyarisi/ai";
import { PUZZLES, answersFor } from "../src/kelimeyarisi/bank";
import { kelimeYarisiGame as G, type KelimeYarisiState } from "../src/kelimeyarisi/game";
import { KELIMEYARISI_FIELDS, YARIS_AFTER_FIRST, YARIS_REVEAL, lettersKey, sameLetters, standing, type KelimeYarisiRules } from "../src/kelimeyarisi/view";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<KelimeYarisiRules>(KELIMEYARISI_FIELDS);
const live = G.live!;
const word = (s: KelimeYarisiState) => PUZZLES[s.order[s.question]!]![0]!;
const guess = (s: KelimeYarisiState, seat: number, ms: number) => G.apply(live.advance(s, ms), seat, { type: "guess", word: word(s) });

describe("kelime yarışı soruları", () => {
  it("her soru sözlükte, 4–9 harf; öbür cevaplar aynı harflerden", () => {
    expect(PUZZLES.length).toBeGreaterThan(900);
    for (const [first, ...others] of PUZZLES) {
      expect([first, isWord(first!)]).toEqual([first, true]);
      expect(first!.length).toBeGreaterThanOrEqual(4);
      for (const o of others) expect(sameLetters(first!, o) && isWord(o)).toBe(true);
    }
    expect(answersFor("malek")).toContain("kalem");
  });
});

describe("kelime yarışı kuralları", () => {
  it("bulma sırasına göre 10, 7, 5, 3 puan; bulamayan 0", () => {
    let s = G.create(RULES, 4, 5);
    s = guess(s, 2, 3000);
    s = guess(s, 0, 1000);
    s = guess(s, 3, 1000);
    expect(s.stage).toBe("solve");
    s = G.apply(s, 1, { type: "giveUp" });
    expect(s.stage).toBe("reveal");
    expect(s.gained).toEqual([7, 0, 10, 5]);
    expect(s.found[2]!.ms).toBe(3000);
    expect(s.times).toEqual([4000, 60_000, 3000, 5000]);
  });

  it("ilk bulandan sonra öbürlerine 20 saniye kalır; süre bitince cevap görünür", () => {
    let s = guess(G.create(RULES, 2, 5), 0, 5000);
    expect(s.limit).toBe(5000 + YARIS_AFTER_FIRST);
    s = live.advance(s, YARIS_AFTER_FIRST);
    expect(s.stage).toBe("reveal");
    expect(G.viewFor(s, 1).answers![0]).toBe(word(s));
    s = live.advance(s, YARIS_REVEAL);
    expect(s).toMatchObject({ stage: "solve", question: 1 });
  });

  it("herkes hazır deyince beklemeden sıradaki kelime", () => {
    let s = live.advance(G.create(RULES, 2, 5), 60_000);
    s = G.apply(s, 0, { type: "ready" });
    expect(s.question).toBe(0);
    expect(G.apply(s, 1, { type: "ready" }).question).toBe(1);
  });

  it("yanlış deneme ceza yazmaz ve yalnız deneyene görünür", () => {
    const s = G.apply(G.create(RULES, 2, 5), 0, { type: "guess", word: "zzzz" });
    expect(G.viewFor(s, 0).wrong).toEqual({ word: "zzzz", n: 1 });
    expect(G.viewFor(s, 1).wrong).toBeNull();
    expect(G.acting(s)).toEqual([0, 1]);
  });

  it("ipuçları: yarısında ilk, dörtte üçünde son harf", () => {
    const s = G.create(RULES, 2, 5);
    const w = word(s);
    const open = (ms: number) => G.viewFor(live.advance(s, ms), 0).hint.map((h) => h ?? "_").join("");
    expect(open(29_000)).toBe("_".repeat(w.length));
    expect(live.wakeIn(s)).toBe(30_000);
    expect(open(30_000)).toBe(w[0] + "_".repeat(w.length - 1));
    expect(open(45_000)).toBe(w[0] + "_".repeat(w.length - 2) + w.at(-1));
  });

  it("aynı harflerden kurulan başka kelime de doğru", () => {
    const at = PUZZLES.findIndex((p) => p.length > 1);
    const s: KelimeYarisiState = { ...G.create(RULES, 2, 5), order: [at], letters: PUZZLES[at]![0]! };
    expect(G.apply(s, 0, { type: "guess", word: PUZZLES[at]![1]! }).found[0]!.word).toBe(PUZZLES[at]![1]);
  });

  it("ayarlar: kelime sayısı, süre ve uzunluk", () => {
    for (const words of [5, 10, 15, 20])
      for (const length of ["short", "mixed", "long"] as const) {
        const s = G.create({ words, length, time: 30 }, 2, words);
        const sizes = s.order.map((k) => PUZZLES[k]![0]!.length);
        expect(new Set(s.order).size).toBe(words);
        if (length === "short") expect(Math.max(...sizes)).toBeLessThanOrEqual(5);
        if (length === "long") expect(Math.min(...sizes)).toBeGreaterThanOrEqual(7);
        if (length === "mixed") expect(sizes).toEqual([...sizes].sort());
        expect(s.limit).toBe(30_000);
      }
  });

  it("puan eşitse toplam süresi kısa olan kazanır", () => {
    const start = G.create({ ...RULES, words: 5 }, 2, 5);
    let s: KelimeYarisiState = { ...start, order: start.order.toReversed(), question: 4, scores: [0, 3], times: [90_000, 0] };
    s = guess(guess(s, 0, 1000), 1, 1000);
    s = G.apply(G.apply(s, 0, { type: "ready" }), 1, { type: "ready" });
    expect(s.scores).toEqual([10, 10]);
    expect(s.winners).toEqual([1]);
  });
});

describe("kelime yarışı: kalabalık ve tekrar", () => {
  it("varsayılan 10 kelime", () => expect(RULES.words).toBe(10));

  it("100 kişi: ilk dörtten sonra 10. sıraya kadar 2, sonrası 1 puan; pas diyen 0", () => {
    let s = G.create(RULES, 100, 5);
    for (let seat = 0; seat < 99; seat++) s = guess(s, seat, 100);
    s = G.apply(s, 99, { type: "giveUp" });
    expect(s.gained.slice(0, 12)).toEqual([10, 7, 5, 3, 2, 2, 2, 2, 2, 2, 1, 1]);
    expect(s.gained.slice(97)).toEqual([1, 1, 0]);
    const view = G.viewFor(s, 99);
    expect(view.passed).toEqual([99]);
    expect([standing(view, 0), standing(view, 11), standing(view, 99)]).toEqual([0, 11, 99]);
    expect(JSON.stringify(view).length).toBeLessThan(4000);
  });

  it("kalabalıkta başkasının bulması olay olarak gitmez, ilk bulan herkese gider", () => {
    const s = guess(guess(G.create(RULES, 20, 5), 3, 1000), 4, 1000);
    const types = (seat: number) => G.viewFor(s, seat).events.map((e) => `${e.type}${e.seat}`);
    expect(types(0)).toEqual(["ask-1", "foundFirst3"]);
    expect(types(4)).toEqual(["ask-1", "foundFirst3", "found4"]);
  });

  it("yakında sorulan kelime yeniden sorulmaz", () => {
    const seen = new Set<string>();
    // 40 oyun art arda, her uzunluk ayarında: havuz yettiği sürece hiçbir kelime ikinci kez çıkmaz.
    for (let i = 0; i < 40; i++) {
      const s = G.create(RULES, 2, i, [...seen]);
      for (const k of s.order) {
        const id = lettersKey(PUZZLES[k]![0]!);
        expect(seen.has(id)).toBe(false);
        seen.add(id);
      }
    }
    const s = G.create(RULES, 2, 7);
    expect(G.question!(G.viewFor(s, 0))).toBe(lettersKey(word(s)));
  });

  it("yeni kelime kalmadıysa listenin başındaki (en eski) kullanılır; aynı oyunda yine tekrar yok", () => {
    const all = PUZZLES.map((p) => lettersKey(p[0]!));
    const s = G.create({ ...RULES, length: "long" }, 2, 3, all);
    const long = PUZZLES.flatMap((p, k) => (p[0]!.length >= 7 ? [k] : []));
    expect(s.order).toEqual(long.slice(0, 10));
  });
});

describe("kelime yarışı botları", () => {
  it("bot zamanı gelince bulur; Zor, Kolay'dan hızlı", () => {
    const s = G.create(RULES, 2, 5);
    for (const level of LEVELS) {
      const ms = live.botIn({ ...s, luck: [[0.5, 0.9], [0.5, 0.9]] }, 1, level)!;
      expect(ms).toBeGreaterThan(1500);
      expect(botTime(level, 6, 0.5, 0)).toBeNull();
    }
    const [easy, medium, hard] = LEVELS.map((l) => botTime(l, 6, 0.5, 0.9)!) as [number, number, number];
    expect(hard).toBeLessThan(medium);
    expect(medium).toBeLessThan(easy);
  });

  it("botlarla biter", () => {
    for (const players of G.seats) expect(playOut(G, { rules: RULES, players, seed: players, levels: ["hard"] }).view.winners!.length).toBeGreaterThan(0);
  });

  it("görüş cevabı, başkasının kelimesini ve botların şansını taşımaz", () => {
    const s = guess(G.create(RULES, 3, 7), 0, 2000);
    expectNoLeak(G, s, (copy, seat) => {
      copy.rng ^= 0xffff;
      copy.luck = [];
      copy.order = copy.order.map((k: number, i: number) => (i === copy.question ? k : 0));
      if (seat !== 0) copy.found[0].word = "xxxx";
    });
    expect(JSON.stringify(G.viewFor(s, 1))).not.toContain(`"${word(s)}"`);
  });

  it("bozuk hamle okunmaz", () => {
    expect(G.parseMove({ type: "guess", word: "ığdır" })).toEqual({ type: "guess", word: "ığdır" });
    for (const bad of [null, {}, { type: "guess" }, { type: "guess", word: "a" }, { type: "guess", word: "ABC" }, { type: "guess", word: "a".repeat(20) }]) expect(G.parseMove(bad)).toBeNull();
  });
});
