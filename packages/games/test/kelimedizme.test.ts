import { describe, expect, it } from "vitest";
import { LEVELS, defaultRules } from "../src/core";
import "../src/words/index";
import { isWord, letterIndex } from "../src/words/dictionary";
import { findPlacements } from "../src/kelimedizme/ai";
import { kelimeDizmeGame, type KelimeDizmeState } from "../src/kelimedizme/game";
import {
  DIZME_BAG,
  DIZME_CELLS,
  DIZME_CENTER,
  DIZME_PREMIUM,
  JOKER,
  KELIME_DIZME_FIELDS,
  checkPlacement,
  toCell,
  type DizmeTile,
  type KelimeDizmeRules,
} from "../src/kelimedizme/view";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<KelimeDizmeRules>(KELIME_DIZME_FIELDS);
const letters = (w: string) => [...w].map(letterIndex);
/** `at`den başlayarak kelimeyi dizer (büyük harf: joker). */
const lay = (word: string, at: number, step = 1): DizmeTile[] =>
  [...word].map((ch, i) => ({ at: at + i * step, letter: letterIndex(ch.toLocaleLowerCase("tr")), joker: ch !== ch.toLocaleLowerCase("tr") }));
const boardWith = (...tiles: DizmeTile[]) => {
  const board = Array.from({ length: DIZME_CELLS }, () => 0);
  for (const t of tiles) board[t.at] = toCell(t.letter, t.joker);
  return board;
};
const game = (over: Partial<KelimeDizmeState>, players = 2): KelimeDizmeState => ({ ...kelimeDizmeGame.create(RULES, players, 3), turn: 0, ...over });

describe("sözlük", () => {
  it("bilinen kelimeler var, uydurma ve kaba kelimeler yok", () => {
    for (const w of ["ev", "kalem", "kitaplık", "çaydanlık", "yüzme", "gidiş", "ağaç", "ığıl", "işçi"]) expect([w, isWord(w)]).toEqual([w, true]);
    for (const w of ["kalemx", "abc", "geldim", "", "k", "istanbul", "orospu"]) expect([w, isWord(w)]).toEqual([w, false]);
  });
});

describe("kelime dizmece tahtası", () => {
  it("torbada 100 harf; tahta dört yandan bakışımlı", () => {
    expect(DIZME_BAG).toHaveLength(100);
    expect(DIZME_BAG.filter((l) => l === JOKER)).toHaveLength(2);
    for (let i = 0; i < DIZME_CELLS; i++) {
      const [r, c] = [Math.floor(i / 15), i % 15];
      expect(DIZME_PREMIUM[c * 15 + r]).toBe(DIZME_PREMIUM[i]);
      expect(DIZME_PREMIUM[(14 - r) * 15 + c]).toBe(DIZME_PREMIUM[i]);
    }
    expect(DIZME_PREMIUM[DIZME_CENTER]).toBe("k2");
  });

  it("ilk kelime ortadan geçer ve iki kat sayılır", () => {
    const blank = boardWith();
    expect(checkPlacement(blank, lay("ev", 0))).toMatchObject({ ok: false, problem: "center" });
    // e1 + v7 = 8, orta ×2.
    expect(checkPlacement(blank, lay("ev", DIZME_CENTER))).toMatchObject({ ok: true, points: 16 });
    expect(checkPlacement(blank, lay("e", DIZME_CENTER))).toMatchObject({ ok: false });
  });

  it("kelime yerdekine değmeli, tek çizgide ve aralıksız olmalı", () => {
    const board = boardWith(...lay("ev", DIZME_CENTER));
    expect(checkPlacement(board, lay("at", 0))).toMatchObject({ ok: false, problem: "touch" });
    expect(checkPlacement(board, [lay("a", 0)[0]!, lay("a", 16)[0]!])).toMatchObject({ ok: false, problem: "line" });
    expect(checkPlacement(board, [lay("a", 110)[0]!, lay("a", 115)[0]!])).toMatchObject({ ok: false, problem: "gap" });
    expect(checkPlacement(board, lay("z", 114))).toMatchObject({ ok: false, problem: "word", bad: ["evz"] });
  });

  it("çapraz kelimeler de sayılır; özel kare yalnız ilk konduğunda", () => {
    const board = boardWith(...lay("ev", DIZME_CENTER));
    // "evli": l ve harf ×2 karesindeki i eklenir; ortadaki kelime ×2 yeniden sayılmaz.
    const check = checkPlacement(board, lay("li", 114));
    expect(check).toMatchObject({ ok: true, points: 1 + 7 + 1 + 2, words: [{ word: "evli" }] });
    // Altına "at": e-a çapraz geçersizse reddedilir.
    expect(checkPlacement(board, lay("zz", DIZME_CENTER + 15))).toMatchObject({ ok: false, problem: "word" });
  });

  it("joker 0 puan; 7 harfin hepsi +50", () => {
    expect(checkPlacement(boardWith(), lay("eV", DIZME_CENTER))).toMatchObject({ points: 2 });
    const seven = checkPlacement(boardWith(), lay("kitapçı", DIZME_CENTER - 3));
    expect(seven.ok && seven.points).toBeGreaterThan(50 + 2 * 14);
  });
});

describe("kelime dizmece kuralları", () => {
  it("kelime konur, ıstaka torbadan dolar, sıra geçer", () => {
    const s = game({ racks: [letters("evkalem"), letters("aaaaaaa")] });
    const next = kelimeDizmeGame.apply(s, 0, { type: "place", tiles: lay("ev", DIZME_CENTER) });
    expect(next.scores).toEqual([16, 0]);
    expect(next.racks[0]).toHaveLength(7);
    expect(next.bag).toHaveLength(s.bag.length - 2);
    expect(next.turn).toBe(1);
    expect(next.last).toMatchObject({ seat: 0, points: 16, words: [{ word: "ev" }] });
    expect(() => kelimeDizmeGame.apply(s, 0, { type: "place", tiles: lay("oz", DIZME_CENTER) })).toThrow();
  });

  it("harf değiştirme torbada 7 harf ister; art arda puansız hamleler oyunu bitirir", () => {
    const s = game({ racks: [letters("evkalem"), letters("aaaaaaa")] });
    const swapped = kelimeDizmeGame.apply(s, 0, { type: "swap", letters: letters("ev") });
    expect(swapped.bag).toHaveLength(s.bag.length);
    expect(() => kelimeDizmeGame.apply({ ...s, bag: [1, 2] }, 0, { type: "swap", letters: letters("e") })).toThrow();
    let end: KelimeDizmeState = { ...s, scores: [50, 40] };
    for (let i = 0; i < 4; i++) end = kelimeDizmeGame.apply(end, end.turn, { type: "pass" });
    expect(end.phase).toBe("over");
    // Eldekiler düşer: evkalem 1+7+1+1+1+1+2 = 14, aaaaaaa 7.
    expect(end.scores).toEqual([36, 33]);
    expect(end.result!.notes[0]!.code).toBe("stalled");
  });

  it("torba bitince harflerini bitiren, öbürlerinin kalanını alır", () => {
    const s = game({ racks: [letters("ev"), letters("ja")], bag: [], scores: [0, 100] });
    const end = kelimeDizmeGame.apply(s, 0, { type: "place", tiles: lay("ev", DIZME_CENTER) });
    expect(end.scores).toEqual([16 + 11, 89]);
    expect(end.winners).toEqual([1]);
  });

  it("kısa oyunda torba yarısı kadar", () => {
    expect(kelimeDizmeGame.create({ bag: "half" }, 2, 1).bag).toHaveLength(36);
    expect(kelimeDizmeGame.create({ bag: "full" }, 2, 1).bag).toHaveLength(86);
  });
});

describe("kelime dizmece yapay zekâsı", () => {
  it("bulduğu her kelime geçerli ve puanı motorla aynı", () => {
    let s = game({ racks: [letters("kalemir"), letters("saryone")] });
    for (let i = 0; i < 5; i++) {
      const all = findPlacements(s.board, i % 2 ? [...s.racks[s.turn]!.slice(0, 6), JOKER] : s.racks[s.turn]!);
      expect(all.length).toBeGreaterThan(5);
      for (let k = 0; k < all.length; k += Math.ceil(all.length / 300)) {
        const check = checkPlacement(s.board, all[k]!.tiles);
        expect(check).toMatchObject({ ok: true, points: all[k]!.points });
      }
      s = kelimeDizmeGame.apply(s, s.turn, kelimeDizmeGame.decide(kelimeDizmeGame.viewFor(s, s.turn), "hard", () => 0.5));
    }
  });

  it("botlarla biter; harf kaybolmaz", () => {
    for (const players of kelimeDizmeGame.seats)
      for (const level of LEVELS) {
        const { view } = playOut(kelimeDizmeGame, {
          rules: { bag: players === 2 ? "full" : "half" }, players, seed: players, levels: [level],
          check: (s: KelimeDizmeState) => expect(s.bag.length + s.racks.flat().length + s.board.filter((c) => c !== 0).length).toBe(players === 2 ? 100 : 50),
        });
        expect(view.winners!.length).toBeGreaterThan(0);
      }
  }, 60_000);

  it("Zor, Kolay'ı yener", () => {
    for (let seed = 1; seed <= 3; seed++) expect(playOut(kelimeDizmeGame, { rules: RULES, players: 2, seed, levels: ["hard", "easy"] }).view.winners).toEqual([0]);
  }, 60_000);

  it("görüş başkasının harflerini ve torbayı taşımaz", () => {
    expectNoLeak(kelimeDizmeGame, kelimeDizmeGame.create(RULES, 3, 7), (copy, seat) => {
      copy.rng ^= 0xffff;
      const other = (seat + 1) % 3;
      copy.bag.reverse();
      [copy.racks[other][0], copy.bag[5]] = [copy.bag[5], copy.racks[other][0]];
    });
  });

  it("bozuk hamle okunmaz", () => {
    expect(kelimeDizmeGame.parseMove({ type: "place", tiles: [{ at: 3, letter: 2, joker: false }] })).toEqual({ type: "place", tiles: [{ at: 3, letter: 2, joker: false }] });
    for (const bad of [null, {}, { type: "place", tiles: [] }, { type: "place", tiles: [{ at: 225, letter: 1, joker: false }] }, { type: "place", tiles: [{ at: 1, letter: 29, joker: true }] }, { type: "swap", letters: [30] }, { type: "swap", letters: [] }])
      expect(kelimeDizmeGame.parseMove(bad)).toBeNull();
  });
});
