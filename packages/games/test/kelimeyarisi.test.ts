import { describe, expect, it } from "vitest";
import { LEVELS, defaultRules, multiValue, normalizeRules, parseRules } from "../src/core";
import "../src/words/index";
import { isWord } from "../src/words/dictionary";
import { botTime } from "../src/kelimeyarisi/ai";
import { PUZZLES, answersFor } from "../src/kelimeyarisi/bank";
import { kelimeYarisiGame as G, type KelimeYarisiState } from "../src/kelimeyarisi/game";
import { KELIMEYARISI_FIELDS, YARIS_AFTER_FIRST, YARIS_CATEGORIES, YARIS_CATEGORY_AT, YARIS_HINT_EVERY, YARIS_LEVELS, YARIS_REVEAL, extraTime, lettersKey, lettersOpen, sameLetters, standing, type KelimeYarisiRules } from "../src/kelimeyarisi/view";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<KelimeYarisiRules>(KELIMEYARISI_FIELDS);
const live = G.live!;
const word = (s: KelimeYarisiState) => PUZZLES[s.order[s.question]!]!.answers[0]!;
/** İlk kelimesi tek kelime olan aynı oyun. */
const single = (s: KelimeYarisiState): KelimeYarisiState => {
  const at = PUZZLES.findIndex((p) => p.answers[0] === "kalem");
  return { ...s, order: [at, ...s.order.slice(1)], letters: "lakem" };
};
const guess = (s: KelimeYarisiState, seat: number, ms: number) => G.apply(live.advance(s, ms), seat, { type: "guess", word: word(s) });

describe("kelime yarışı soruları", () => {
  it("tek kelime 4–11, ikili 5–12 harf; harfleri aynı iki soru yok; öbür cevaplar aynı harflerden ve sözlükte", () => {
    expect(PUZZLES.length).toBeGreaterThan(4500);
    expect(new Set(PUZZLES.map((p) => lettersKey(p.answers[0]!))).size).toBe(PUZZLES.length);
    for (const { answers, gap, categories, level } of PUZZLES) {
      const [first, ...others] = answers as [string, ...string[]];
      const ok = gap === 0 ? first.length >= 4 && first.length <= 11 : first.length >= 5 && first.length <= 12 && Math.max(gap, first.length - gap) <= 9;
      expect([first, ok, categories.length > 0, level in YARIS_LEVELS]).toEqual([first, true, true, true]);
      for (const o of others) expect([o, sameLetters(first, o)]).toEqual([o, true]);
      if (gap > 0) expect(others).toEqual([]);
    }
    // Özel adlar dışında sorulanların neredeyse hepsi oyunun sözlüğünde.
    const plain = PUZZLES.filter((p) => p.gap === 0 && !p.categories.includes("yer"));
    expect(plain.filter((p) => !isWord(p.answers[0]!)).length / plain.length).toBeLessThan(0.05);
  });

  it("her kategoride ve seviyede bol kelime var; çocuk kelimelerinin başka bir kategorisi de var", () => {
    for (const c of YARIS_CATEGORIES) expect([c, PUZZLES.filter((p) => p.categories.includes(c)).length > 150]).toEqual([c, true]);
    YARIS_LEVELS.forEach((_, l) => expect(PUZZLES.filter((p) => p.level === l).length).toBeGreaterThan(800));
    for (const p of PUZZLES) if (p.categories.includes("cocuk")) expect([p.answers[0], p.categories.length > 1]).toEqual([p.answers[0], true]);
  });

  it("aynı harflerden kurulan kelimeler bulunur", () => {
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

  it("ilk bulandan sonra öbürlerine 30 saniye kalır; süre bitince cevap görünür", () => {
    let s = guess(G.create(RULES, 2, 5), 0, 5000);
    const left = YARIS_AFTER_FIRST + extraTime(word(s).length);
    expect(s.limit).toBe(5000 + left);
    s = live.advance(s, left);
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

  const hint = (s: KelimeYarisiState, seat = 0) => G.viewFor(s, seat).hint.map((h) => h ?? "_").join("");

  it("ipuçları: her 10 saniyede bir harf, önce ilk, sonra son; iki harf kapalı kalır", () => {
    const start = G.create(RULES, 2, 5);
    const s = { ...single(start), hints: [0, 4, 2] };
    const open = (ms: number) => hint(live.advance(s, ms));
    expect([open(9_999), open(10_000), open(20_000), open(30_000), open(59_000)]).toEqual(["_____", "k____", "k___m", "k_l_m", "k_l_m"]);
    expect(live.wakeIn(s)).toBe(YARIS_CATEGORY_AT);
    expect(live.wakeIn(live.advance(s, 12_000))).toBe(8_000);
    // Hepsi açılınca yalnız süre beklenir.
    expect(live.wakeIn(live.advance(s, 31_000))).toBe(29_000);
  });

  it("her kelimede ipucu sırası kelimenin kendi yerlerindendir ve en az iki harf kapalı kalır", () => {
    for (let seed = 0; seed < 60; seed++) {
      let s = G.create({ ...RULES, words: 20, time: 90 }, 2, seed);
      for (let q = 0; q < 20; q++) {
        const { answers, gap } = PUZZLES[s.order[s.question]!]!;
        const length = answers[0]!.length;
        expect(new Set(s.hints).size).toBe(length - 2);
        expect(s.hints.slice(0, 2)).toEqual([0, gap > 0 ? gap : length - 1]);
        s = live.advance(live.advance(s, s.limit), YARIS_REVEAL);
      }
    }
  });

  it("uzun kelimede süre ve açılan harf artar", () => {
    expect([4, 6, 7, 8, 10, 12].map(extraTime)).toEqual([0, 0, 5_000, 10_000, 20_000, 30_000]);
    const open = (length: number) => [9_999, 10_000, 20_000, 30_000].map((ms) => lettersOpen(length, ms));
    expect([7, 8, 9, 10, 12].map(open)).toEqual([[0, 1, 2, 3], [0, 2, 3, 4], [0, 2, 3, 4], [0, 2, 4, 5], [0, 2, 4, 5]]);
    const at = PUZZLES.findIndex((p) => p.answers[0]!.length === 10 && p.gap === 0);
    let s = { ...G.create(RULES, 2, 5), question: 9 };
    s = { ...s, order: s.order.map(() => at), question: 8 };
    // Sıradaki kelimeye geçince yeni kelimenin süresi kurulur.
    s = live.advance(live.advance(s, s.limit), YARIS_REVEAL);
    expect(s).toMatchObject({ question: 9, stage: "solve", limit: 80_000 });
    expect(live.wakeIn(live.advance(s, 10_000))).toBe(10_000);
    const last = live.advance(s, 79_000);
    expect(G.viewFor(last, 0).hint.filter((h) => h === null)).toHaveLength(2);
    // Rakip bulunca kalan süre de uzundur; bulamayana kelimenin tam süresi yazılır.
    s = G.apply(live.advance(s, 1_000), 0, { type: "guess", word: PUZZLES[at]!.answers[0]! });
    expect(s.limit).toBe(1_000 + YARIS_AFTER_FIRST + 20_000);
    const before = s.times[1]!;
    s = live.advance(s, s.limit);
    expect(s.times[1]! - before).toBe(80_000);
  });

  it("rakip kelimeyi bulsa da ipucu 10 saniyede bir sürer", () => {
    let s = guess(single(G.create(RULES, 2, 5)), 1, 8_000);
    const seen: string[] = [];
    // Masa sahibi gibi: hep `wakeIn` kadar ilerler.
    while (s.stage === "solve") {
      seen.push(hint(s));
      s = live.advance(s, live.wakeIn(s)!);
    }
    expect([...new Set(seen)].map((h) => h.replaceAll("_", "").length)).toEqual([0, 1, 2, 3]);
    expect(YARIS_AFTER_FIRST).toBeGreaterThanOrEqual(3 * YARIS_HINT_EVERY);
  });

  it("aynı harflerden kurulan başka kelime de doğru", () => {
    const at = PUZZLES.findIndex((p) => p.answers.length > 1);
    const s: KelimeYarisiState = { ...G.create(RULES, 2, 5), order: [at], letters: PUZZLES[at]!.answers[0]! };
    expect(G.apply(s, 0, { type: "guess", word: PUZZLES[at]!.answers[1]! }).found[0]!.word).toBe(PUZZLES[at]!.answers[1]);
  });

  it("ayarlar: kelime sayısı ve süre; karışıkta kolaydan zora gider", () => {
    for (const words of [5, 10, 15, 20]) {
      const s = G.create({ ...RULES, words, time: 30 }, 2, words);
      const levels = s.order.map((k) => PUZZLES[k]!.level);
      expect(new Set(s.order).size).toBe(words);
      expect(levels).toEqual([...levels].sort());
      expect([levels[0], levels.at(-1)]).toEqual([0, 3]);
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
        const id = lettersKey(PUZZLES[k]!.answers[0]!);
        expect(seen.has(id)).toBe(false);
        seen.add(id);
      }
    }
    const s = G.create(RULES, 2, 7);
    expect(G.question!(G.viewFor(s, 0))).toBe(lettersKey(word(s)));
  });

  it("yeni kelime kalmadıysa listenin başındaki (en eski) kullanılır; aynı oyunda yine tekrar yok", () => {
    const all = PUZZLES.map((p) => lettersKey(p.answers[0]!));
    const s = G.create({ ...RULES, categories: "mutfak", level: "hard" }, 2, 3, all);
    const mine = PUZZLES.flatMap((p, k) => (p.categories.includes("mutfak") && p.level === 2 ? [k] : []));
    expect(s.order).toEqual(mine.slice(0, 10));
  });
});

describe("kelime yarışı kategorileri ve seviyeleri", () => {
  const picks = (rules: Partial<KelimeYarisiRules>, seed: number) => G.create({ ...RULES, ...rules }, 2, seed).order.map((k) => PUZZLES[k]!);

  it("seçilen kategorilerden eşit pay gelir; başka kategoriden gelmez", () => {
    for (let seed = 0; seed < 20; seed++) {
      const list = picks({ categories: "mutfak,spor" }, seed);
      const s = G.create({ ...RULES, categories: "mutfak,spor" }, 2, seed);
      expect(s.labels.filter((l) => l === "mutfak")).toHaveLength(5);
      expect(s.labels.filter((l) => l === "spor")).toHaveLength(5);
      for (const p of list) expect(p.categories.some((c) => c === "mutfak" || c === "spor")).toBe(true);
    }
  });

  it("seçilen seviyenin dışına çıkılmaz; birden çok seviye kolaydan zora dizilir", () => {
    for (let seed = 0; seed < 10; seed++) {
      expect(new Set(picks({ level: "easy" }, seed).map((p) => p.level))).toEqual(new Set([0]));
      expect(picks({ level: "medium,extreme" }, seed).map((p) => p.level)).toEqual([1, 1, 1, 1, 1, 3, 3, 3, 3, 3]);
    }
  });

  it("seçilenlerde yeterli kelime yoksa en yakın seviyeden tamamlanır; her seçimde oyun kurulur", () => {
    for (const category of YARIS_CATEGORIES)
      for (const level of YARIS_LEVELS) {
        const list = picks({ words: 20, categories: category, level }, 3);
        expect([category, level, new Set(list).size]).toEqual([category, level, 20]);
        expect(list.every((p) => p.categories.includes(category))).toBe(true);
      }
    // Tamamlama da rastgele: farklı oyunda aynı kelimeler gelmez.
    const [a, b] = [1, 2].map((seed) => new Set(picks({ categories: "deyim", level: "easy" }, seed)));
    expect([...a!].filter((p) => b!.has(p)).length).toBeLessThan(5);
  });

  it("10 kelimede birkaç ikili kelime çıkar; yalnız Kolay'da çıkmaz", () => {
    for (let seed = 0; seed < 20; seed++) {
      const many = picks({}, seed).filter((p) => p.gap > 0).length;
      expect(many).toBeGreaterThanOrEqual(1);
      expect(many).toBeLessThanOrEqual(4);
      expect(picks({ level: "easy" }, seed).filter((p) => p.gap > 0)).toEqual([]);
    }
  });

  it("kategori 10 saniye sonra görünür; tek konu seçiliyse baştan; Çocuklar'da kelimenin konusu", () => {
    const at = (categories: string, ms: number) => G.viewFor(live.advance(G.create({ ...RULES, categories }, 2, 4), ms), 0).category;
    expect(at("all", YARIS_CATEGORY_AT - 1)).toBeNull();
    expect(at("all", YARIS_CATEGORY_AT)).not.toBeNull();
    expect(at("spor", 0)).toBe("spor");
    expect(at("cocuk", 0)).toBeNull();
    expect(at("cocuk", YARIS_CATEGORY_AT)).not.toBe("cocuk");
    expect(["eylem", "sifat", "isim"]).toContain(at("diger", YARIS_CATEGORY_AT));
  });

  it("ikili kelime: uzunluklar görünür, iki kelimenin ilk, sonra son harfleri açılır, bitişik yazılınca doğru sayılır", () => {
    const k = PUZZLES.findIndex((p) => p.answers[0] === "dişfırçası");
    const s: KelimeYarisiState = { ...G.create(RULES, 2, 5), order: [k], letters: "dişfırçası", hints: [0, 3, 9, 2] };
    expect(G.viewFor(s, 0).gap).toBe(3);
    const open = (ms: number) => G.viewFor(live.advance(s, ms), 0).hint.map((h) => h ?? "_").join("");
    // 10 harf: ilk iki ipucu ikişer harf açar.
    expect([open(9_999), open(10_000), open(20_000)]).toEqual(["__________", "d__f______", "d_şf_____ı"]);
    expect(G.apply(s, 0, { type: "guess", word: "dişfırçası" }).found[0]).not.toBeNull();
  });

  it("çoklu ayar: bozuk, sırasız ve hepsi seçili değer kabul edilmez", () => {
    const parse = (categories: unknown) => parseRules(KELIMEYARISI_FIELDS, { ...RULES, categories });
    expect(parse("mutfak,spor")).toEqual({ ...RULES, categories: "mutfak,spor" });
    for (const bad of ["", "spor,mutfak", "spor,spor", "xyz", "mutfak,xyz", YARIS_CATEGORIES.join(","), 3, null]) expect(parse(bad)).toBeNull();
    expect(multiValue(YARIS_CATEGORIES, ["spor", "mutfak"])).toBe("mutfak,spor");
    expect(multiValue(YARIS_CATEGORIES, YARIS_CATEGORIES)).toBe("all");
    // Eski kayıttaki "Kısa / Uzun kelimeler" ayarı düşer.
    expect(normalizeRules(KELIMEYARISI_FIELDS, { words: 5, time: 45, length: "short" })).toEqual({ ...RULES, words: 5, time: 45 });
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
      copy.labels = [];
      if (seat !== 0) copy.found[0].word = "xxxx";
    });
    expect(JSON.stringify(G.viewFor(s, 1))).not.toContain(`"${word(s)}"`);
  });

  it("bozuk hamle okunmaz", () => {
    expect(G.parseMove({ type: "guess", word: "ığdır" })).toEqual({ type: "guess", word: "ığdır" });
    for (const bad of [null, {}, { type: "guess" }, { type: "guess", word: "a" }, { type: "guess", word: "ABC" }, { type: "guess", word: "a".repeat(20) }]) expect(G.parseMove(bad)).toBeNull();
  });
});
