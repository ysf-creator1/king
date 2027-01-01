import { describe, expect, it } from "vitest";
import { defaultRules, parseRules } from "../src/core";
import { KINDS, TILE_COUNT, WILD, faceOf, kindFrom } from "../src/tiles/tiles";
import { yuzBirGame, type YuzBirState } from "../src/yuzbir/game";
import { YUZBIR_FIELDS, chainOnto, discardFine, handPairs, layProblem, limitReached, placesFor, rackChains, readGroups, swapFor, type YuzBirRules } from "../src/yuzbir/view";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<YuzBirRules>(YUZBIR_FIELDS);
const id = (color: number, number: number, copy = 0) => kindFrom(color, number) + copy * KINDS;
const run = (color: number, from: number, n: number, copy = 0) => Array.from({ length: n }, (_, i) => id(color, from + i, copy));

/** Gösterge mavi 5: okey mavi 6. */
const INDICATOR = id(1, 5);
const OKEY = id(1, 6);

function checkTiles(state: YuzBirState): void {
  const all = [state.indicator, ...state.pile, ...state.hands.flat(), ...state.discards.flat(), ...state.table.flatMap((m) => m.tiles)];
  expect(all).toHaveLength(TILE_COUNT);
  expect(new Set(all).size).toBe(TILE_COUNT);
}

/** 0. oyuncunun eli belli; diğerleri kalan taşlardan. */
function rigged(hand: number[], rules: Partial<YuzBirRules> = {}, patch: Partial<YuzBirState> = {}): YuzBirState {
  const state = yuzBirGame.create({ ...RULES, ...rules }, 4, 1);
  const onTable = (patch.table ?? []).flatMap((m) => m.tiles);
  const rest = Array.from({ length: TILE_COUNT }, (_, i) => (i * 37) % TILE_COUNT).filter((t) => !hand.includes(t) && t !== INDICATOR && !onTable.includes(t));
  state.indicator = INDICATOR;
  state.hands = [hand, rest.splice(0, 21), rest.splice(0, 21), rest.splice(0, 21)];
  state.pile = rest;
  state.turn = state.starter = 0;
  state.step = "play";
  return { ...state, ...patch };
}
const play = yuzBirGame.apply;
const viewOf = (state: YuzBirState, seat = 0) => yuzBirGame.viewFor(state, seat);

const HIGH = [run(0, 10, 4), run(2, 10, 4), run(3, 4, 3)]; // 46 + 46 + 15 = 107
const JUNK = [id(0, 1), id(0, 3), id(1, 1), id(1, 8), id(1, 10), id(2, 2), id(2, 5), id(2, 7), id(3, 1), id(3, 8), id(3, 11)];

describe("101 motoru", () => {
  it("dağıtım: başlayan 22, diğerleri 21 taş", () => {
    const state = yuzBirGame.create(RULES, 4, 3);
    checkTiles(state);
    expect(state.hands.map((h) => h.length).sort()).toEqual([21, 21, 21, 22]);
    expect(state.hands[state.starter]).toHaveLength(22);
    expect(state.pile).toHaveLength(20);
  });

  it("101'den azla açılmaz; 101 ve üstüyle açılır; seriler 13'te biter", () => {
    const state = rigged([...HIGH.flat(), ...JUNK]);
    expect(readGroups(HIGH, OKEY)).toMatchObject({ kind: "melds", points: 107 });
    expect(layProblem(viewOf(state), HIGH.slice(0, 2))).toBe("need");
    expect(() => play(state, 0, { type: "lay", groups: HIGH.slice(0, 2) })).toThrow("need");
    const opened = play(state, 0, { type: "lay", groups: HIGH });
    expect(opened.opened).toEqual(["melds", null, null, null]);
    expect(opened.hands[0]).toEqual(JUNK);
    expect(opened.table).toHaveLength(3);
    checkTiles(opened);
    expect(readGroups([[id(0, 12), id(0, 13), id(0, 1)]], OKEY)).toBeNull();
    // Açtıktan sonra az puanlı per de konur.
    expect(layProblem({ ...viewOf(opened), hand: [...opened.hands[0]!, ...run(0, 1, 3, 1)] }, [run(0, 1, 3, 1)])).toBeNull();
  });

  it("beş çiftle açılır; çift açan per koyamaz ama işleyebilir", () => {
    const pairs = [1, 3, 5, 7, 9].map((n) => [id(0, n), id(0, n, 1)]);
    const rest = [...run(3, 1, 3), id(2, 4), id(2, 9), id(2, 12), id(1, 2), id(1, 9), id(1, 12), id(3, 8), id(3, 10), id(3, 12)];
    const state = rigged([...pairs.flat(), ...rest]);
    expect(layProblem(viewOf(state), pairs.slice(0, 4))).toBe("need");
    const opened = play(state, 0, { type: "lay", groups: pairs });
    expect(opened.opened[0]).toBe("pairs");
    expect(layProblem(viewOf(opened), [run(3, 1, 3)])).toBe("kind");
    const withRun = { ...opened, table: [...opened.table, { id: 90, seat: 1, type: "run" as const, tiles: run(2, 1, 3), faces: run(2, 1, 3) }] };
    expect(play(withRun, 0, { type: "add", tile: id(2, 4), meld: 90, end: "end" }).table.at(-1)!.tiles).toEqual(run(2, 1, 4));
  });

  it("yerde çift açan varsa per açan da çift indirir; yoksa indiremez; son taş elde kalır", () => {
    const pairs = [[id(0, 2), id(0, 2, 1)], [id(2, 7), id(2, 7, 1)]];
    const hand = [...pairs.flat(), OKEY, id(3, 9)];
    const pairMeld = { id: 7, seat: 2, type: "pair" as const, tiles: [id(3, 4), id(3, 4, 1)], faces: [id(3, 4), id(3, 4)] };
    const noPairs = rigged(hand, {}, { opened: ["melds", null, null, null] });
    expect(layProblem(viewOf(noPairs), pairs)).toBe("kind");
    expect(handPairs(viewOf(noPairs))).toBeNull();
    const state = rigged(hand, {}, { opened: ["melds", null, "pairs", null], table: [pairMeld], nextMeld: 8 });
    // Okey eşsiz kalır, çifte sokulmaz.
    expect(handPairs(viewOf(state))).toEqual(pairs);
    const laid = play(state, 0, { type: "lay", groups: pairs });
    expect(laid.hands[0]).toEqual([OKEY, id(3, 9)]);
    expect(laid.opened[0]).toBe("melds");
    expect(laid.table.slice(1).map((m) => m.type)).toEqual(["pair", "pair"]);
    checkTiles(laid);
    // Açmamış oyuncu çiftle (5 çift olmadan) indiremez.
    expect(handPairs(viewOf(rigged(hand, {}, { opened: [null, null, "pairs", null], table: [pairMeld] })))).toBeNull();
    // El yalnız çiftlerse biri elde kalır.
    expect(handPairs({ ...viewOf(state), hand: pairs.flat() })).toEqual([pairs[0]]);
  });

  it("işleme: serinin iki ucuna, kütün eksik rengine; okey her uca; açmadan işlenemez", () => {
    const seq = { id: 1, seat: 1, type: "run" as const, tiles: run(0, 5, 3), faces: run(0, 5, 3) };
    const set = { id: 2, seat: 1, type: "set" as const, tiles: [id(0, 9), id(1, 9), id(2, 9)], faces: [id(0, 9), id(1, 9), id(2, 9)] };
    expect(placesFor(seq, id(0, 8), OKEY)).toEqual(["end"]);
    expect(placesFor(seq, id(0, 4), OKEY)).toEqual(["start"]);
    expect(placesFor(seq, OKEY, OKEY)).toEqual(["end", "start"]);
    expect(placesFor(seq, id(1, 8), OKEY)).toEqual([]);
    expect(placesFor(set, id(3, 9), OKEY)).toEqual(["end"]);
    expect(placesFor(set, id(0, 9, 1), OKEY)).toEqual([]);
    expect(placesFor({ ...seq, tiles: run(0, 11, 3), faces: run(0, 11, 3) }, id(0, 1), OKEY)).toEqual([]);

    const hand = [id(0, 8), id(3, 9), ...JUNK];
    const state = rigged(hand, {}, { table: [seq, set] });
    expect(() => play(state, 0, { type: "add", tile: id(0, 8), meld: 1, end: "end" })).toThrow("add");
    const open = { ...state, opened: ["melds", "melds", null, null] as YuzBirState["opened"] };
    const added = play(open, 0, { type: "add", tile: id(0, 8), meld: 1, end: "end" });
    expect(added.table[0]!.faces).toEqual(run(0, 5, 4));
    expect(play(added, 0, { type: "add", tile: id(3, 9), meld: 2, end: "end" }).table[1]!.faces).toHaveLength(4);
  });

  it("okeyli üç taşlık kütte eksik iki renkten hangisi gelirse işlenir; okey öbür rengi tutar; atana ceza da ikisinde", () => {
    // Sarı 9, siyah 9 ve okey: okey ilk boş rengi (1) tutuyor görünür, yine de 1 ve 3 renk işlenir.
    const set3 = { id: 2, seat: 1, type: "set" as const, tiles: [id(0, 9), id(2, 9), OKEY + KINDS], faces: [id(0, 9), id(2, 9), id(1, 9)] };
    expect(placesFor(set3, id(1, 9), OKEY)).toEqual(["end"]);
    expect(placesFor(set3, id(3, 9), OKEY)).toEqual(["end"]);
    expect(placesFor(set3, id(0, 9, 1), OKEY)).toEqual([]);
    const hand = [id(1, 9), ...JUNK];
    const open = { ...rigged(hand, {}, { table: [set3] }), opened: ["melds", "melds", null, null] as YuzBirState["opened"] };
    const added = play(open, 0, { type: "add", tile: id(1, 9), meld: 2, end: "end" });
    // Gerçek 1. renk kendi yerini aldı, okey artık son boş rengi (3) tutar.
    expect(added.table[0]!.faces).toEqual([id(0, 9), id(2, 9), id(3, 9), id(1, 9)]);
    const view = { hand: [id(1, 9), id(3, 9), ...JUNK], okey: OKEY, table: [set3], rules: { tilePenalty: true } } as never;
    expect(discardFine(view, id(1, 9))).toBe("fits");
    expect(discardFine(view, id(3, 9))).toBe("fits");
  });

  it("yerdeki okey: gerçek taşı koyan okeyi alır, okeyi koyana 100 ceza; kütte dört renk tamam olmalı; çiftteki okey de alınır", () => {
    // Okey mavi 6: sarı 5-[okey=sarı 6]-sarı 7 serisini 2. oyuncu koydu.
    const seq = { id: 1, seat: 2, type: "run" as const, tiles: [id(0, 5), OKEY, id(0, 7)], faces: run(0, 5, 3) };
    const set3 = { id: 2, seat: 2, type: "set" as const, tiles: [id(0, 9), id(2, 9), OKEY + KINDS], faces: [id(0, 9), id(2, 9), id(1, 9)] };
    const set4 = { ...set3, id: 3, tiles: [id(0, 12), id(2, 12), id(3, 12), OKEY + KINDS], faces: [id(0, 12), id(2, 12), id(3, 12), id(1, 12)] };
    const pair = { id: 4, seat: 2, type: "pair" as const, tiles: [id(0, 4), OKEY + KINDS], faces: [id(0, 4), id(0, 4)] };
    expect(swapFor(seq, id(0, 6), OKEY)).toBe(OKEY);
    expect(swapFor(seq, id(0, 8), OKEY)).toBeNull();
    expect(swapFor(set3, id(1, 9), OKEY)).toBeNull();
    expect(swapFor(set4, id(1, 12), OKEY)).toBe(OKEY + KINDS);
    expect(swapFor(set4, id(0, 12, 1), OKEY)).toBeNull();
    expect(swapFor(pair, id(0, 4, 1), OKEY)).toBe(OKEY + KINDS);
    expect(swapFor(pair, id(0, 5), OKEY)).toBeNull();

    const hand = [id(0, 6), id(1, 12), ...JUNK];
    const base = rigged(hand, {}, { table: [seq, set4], okeyBy: { [OKEY]: 2, [OKEY + KINDS]: 3 } });
    expect(() => play(base, 0, { type: "swap", tile: id(0, 6), meld: 1 })).toThrow("swap");
    const open = { ...base, opened: ["melds", null, "melds", "melds"] as YuzBirState["opened"] };
    const taken = play(open, 0, { type: "swap", tile: id(0, 6), meld: 1 });
    expect(taken.hands[0]).toContain(OKEY);
    expect(taken.hands[0]).not.toContain(id(0, 6));
    expect(taken.table[0]!.tiles).toEqual(run(0, 5, 3));
    expect(taken.fines).toEqual([0, 0, 100, 0]);
    expect(taken.events.at(-1)).toMatchObject({ type: "okeyLost", seat: 2, value: 100 });
    // Kütün okeyini 3. oyuncu işlemişti: ceza ona.
    const both = play(taken, 0, { type: "swap", tile: id(1, 12), meld: 3 });
    expect(both.fines).toEqual([0, 0, 100, 100]);
    expect(both.table[1]!.faces).toEqual([id(0, 12), id(2, 12), id(3, 12), id(1, 12)]);
    checkTiles(both);
    // Kendi okeyini ya da eşlide eşininkini alınca ceza yok.
    expect(play({ ...open, okeyBy: { [OKEY]: 0 } }, 0, { type: "swap", tile: id(0, 6), meld: 1 }).fines).toEqual([0, 0, 0, 0]);
    const partners = { ...open, rules: { ...open.rules, partners: true } };
    expect(play(partners, 0, { type: "swap", tile: id(0, 6), meld: 1 }).fines).toEqual([0, 0, 0, 0]);
    // Okeyi koyan: açarken perde, ya da işleyerek.
    const layer = rigged([...run(3, 9, 5, 1), id(3, 4), OKEY, id(3, 6), id(0, 12), id(1, 12), id(2, 12), ...JUNK.slice(0, 5)]);
    const opened = play(layer, 0, { type: "lay", groups: [run(3, 9, 5, 1), [id(3, 4), OKEY, id(3, 6)], [id(0, 12), id(1, 12), id(2, 12)]] });
    expect(opened.okeyBy).toEqual({ [OKEY]: 0 });
  });

  it("soldan alınan taş kullanılmadan atılamaz; geri konunca ortadan çekilir", () => {
    const state = rigged([...JUNK, ...run(3, 4, 3), id(3, 13), id(1, 13), id(0, 12), id(2, 12), id(0, 6), id(2, 10), id(0, 10)], {}, { step: "draw" });
    state.discards[3] = [state.hands[3]!.pop()!];
    const tile = state.discards[3][0]!;
    const taken = play(state, 0, { type: "draw", from: "left" });
    expect(viewOf(taken, 1).must).toBe(tile);
    expect(() => play(taken, 0, { type: "discard", tile: JUNK[0]! })).toThrow("must");
    const back = play(taken, 0, { type: "putBack" });
    expect(back).toMatchObject({ step: "draw", must: null, declined: true });
    expect(back.discards[3]).toEqual([tile]);
    expect(() => play(back, 0, { type: "draw", from: "left" })).toThrow("empty");
    const drawn = play(back, 0, { type: "draw", from: "pile" });
    const done = play(drawn, 0, { type: "discard", tile: JUNK[0]! });
    expect(done.declined).toBe(false);
  });

  it("ceza: okey ya da işleyen taş atınca 100; ayar kapalıyken yok", () => {
    const seq = { id: 1, seat: 1, type: "run" as const, tiles: run(0, 5, 3), faces: run(0, 5, 3) };
    const hand = [OKEY, id(0, 8), ...JUNK];
    for (const on of [true, false]) {
      const state = rigged(hand, { tilePenalty: on }, { table: [seq] });
      expect(discardFine(viewOf(state), OKEY)).toBe(on ? "okey" : null);
      expect(discardFine(viewOf(state), id(0, 8))).toBe(on ? "fits" : null);
      expect(discardFine(viewOf(state), JUNK[0]!)).toBeNull();
      expect(play(state, 0, { type: "discard", tile: id(0, 8) }).fines[0]).toBe(on ? 100 : 0);
      expect(play(state, 0, { type: "discard", tile: OKEY }).fines[0]).toBe(on ? 100 : 0);
    }
  });

  it("ceza: yerdeki okeyi aldıran taşı atınca da 100 (açmış ya da açmamış); almıyorsa, ayar kapalıysa ya da son taşsa yok", () => {
    const seq = { id: 1, seat: 2, type: "run" as const, tiles: [id(0, 5), OKEY, id(0, 7)], faces: run(0, 5, 3) };
    const set4 = { id: 2, seat: 2, type: "set" as const, tiles: [id(0, 12), id(2, 12), id(3, 12), OKEY + KINDS], faces: [id(0, 12), id(2, 12), id(3, 12), id(1, 12)] };
    const pair = { id: 3, seat: 2, type: "pair" as const, tiles: [id(0, 4), OKEY + KINDS], faces: [id(0, 4), id(0, 4)] };
    const cases = [
      { table: [seq], tile: id(0, 6) },
      { table: [set4], tile: id(1, 12) },
      { table: [pair], tile: id(0, 4, 1) },
    ];
    for (const { table, tile } of cases) {
      const hand = [tile, ...JUNK];
      for (const mine of [null, "melds", "pairs"] as const) {
        const state = rigged(hand, {}, { table, opened: [mine, null, "melds", null] });
        expect(discardFine(viewOf(state), tile)).toBe("swap");
        const done = play(state, 0, { type: "discard", tile });
        expect(done.fines).toEqual([100, 0, 0, 0]);
        expect(done.events.at(-1)).toMatchObject({ type: "penaltySwap", seat: 0, value: 100 });
      }
      const off = rigged(hand, { tilePenalty: false }, { table });
      expect(play(off, 0, { type: "discard", tile }).fines[0]).toBe(0);
      const last = rigged([tile], {}, { table, opened: ["melds", null, "melds", null] });
      expect(discardFine(viewOf(last), tile)).toBeNull();
    }
    // Aynı sayının yanlış rengi okeyi almaz: ceza yok.
    expect(discardFine(viewOf(rigged([id(3, 6), ...JUNK], {}, { table: [seq] })), id(3, 6))).toBeNull();
  });

  it("puanlama: biten −100; açmayan 200; açan elindeki, çift açan iki katı; okey elde 100", () => {
    const last = (tile: number, opened: YuzBirState["opened"], rules: Partial<YuzBirRules> = {}) => {
      const state = rigged([tile], rules, { opened });
      state.hands[1] = [id(0, 5), id(2, 7)];
      state.hands[2] = [id(0, 4), OKEY + KINDS];
      return play(state, 0, { type: "discard", tile });
    };
    const done = last(id(3, 13), ["melds", "melds", "pairs", null]);
    expect(done.result!.deltas).toEqual([-100, 12, 2 * (4 + 100), 200]);
    expect(done.result!.winner).toBe(0);
    // Okey atarak ya da çiftle bitince herkes iki kat.
    expect(last(OKEY, ["melds", "melds", "pairs", null]).result!.deltas).toEqual([-200, 24, 4 * 104, 400]);
    expect(last(id(3, 13), ["pairs", "melds", "pairs", null]).result!.deltas).toEqual([-200, 24, 4 * 104, 400]);
    // Eşli: bitenin eşine yazılmaz.
    expect(last(id(3, 13), ["melds", "melds", "pairs", null], { partners: true }).result!.deltas).toEqual([-100, 12, 0, 200]);
  });

  it("elde kalan okey el sonunda ayrı söylenir: katlar dahil; açmayana, bitenin eşine ve okeyi olmayana söylenmez", () => {
    const end = (tile: number, opened: YuzBirState["opened"], rules: Partial<YuzBirRules> = {}, hand2 = [id(0, 4), OKEY + KINDS]) => {
      const state = rigged([tile], rules, { opened });
      state.hands[1] = [id(0, 5), id(2, 7)];
      state.hands[2] = hand2;
      return play(state, 0, { type: "discard", tile }).result!;
    };
    const left = (result: ReturnType<typeof end>) => result.notes.filter((n) => n.code === "okeyLeft");
    const normal = end(id(3, 13), ["melds", "melds", "melds", null]);
    expect(left(normal)).toEqual([{ code: "okeyLeft", seat: 2, n: 100 }]);
    expect(normal.deltas).toEqual([-100, 12, 104, 200]);
    expect(left(end(id(3, 13), ["melds", "melds", "pairs", null]))).toEqual([{ code: "okeyLeft", seat: 2, n: 200 }]);
    expect(left(end(OKEY, ["melds", "melds", "pairs", null]))).toEqual([{ code: "okeyLeft", seat: 2, n: 400 }]);
    expect(left(end(id(3, 13), ["melds", "melds", "melds", null], {}, [OKEY, OKEY + KINDS]))).toEqual([{ code: "okeyLeft", seat: 2, n: 200 }]);
    expect(left(end(id(3, 13), ["melds", "melds", null, null]))).toEqual([]);
    // Ortadaki taşlar bitince biten yoktur; okey yine söylenir.
    const dry = rigged([id(3, 13), id(0, 9)], { tilePenalty: false }, { opened: ["melds", "melds", "melds", null], pile: [] });
    dry.hands[1] = [id(0, 5)];
    dry.hands[2] = [OKEY];
    const closed = play(dry, 0, { type: "discard", tile: id(3, 13) }).result!;
    expect(closed.winner).toBeNull();
    expect(left(closed)).toEqual([{ code: "okeyLeft", seat: 2, n: 100 }]);
    expect(left(end(id(3, 13), ["melds", "melds", "melds", null], { partners: true }))).toEqual([]);
    expect(left(end(id(3, 13), ["melds", "melds", "melds", null], {}, [id(0, 4)]))).toEqual([]);
  });

  it("elden bitme: bütün taşlar bir kerede inerse 101 aranmaz; bitenin kazancı iki katı, rakiplerin cezası aynı", () => {
    const groups = [run(0, 1, 5), run(2, 1, 5), run(3, 1, 5), run(0, 6, 3), run(2, 6, 3)];
    const state = rigged([...groups.flat(), id(1, 13)], {});
    expect(readGroups(groups, OKEY)!.points).toBe(45 + 42);
    expect(layProblem(viewOf(state), groups)).toBeNull();
    const done = play(play(state, 0, { type: "lay", groups }), 0, { type: "discard", tile: id(1, 13) });
    expect(done.result!.deltas).toEqual([-200, 200, 200, 200]);
    expect(done.result!.notes.map((n) => n.code)).toContain("fromHand");
    // Başkası açmış olsa da elden bitme sayılır.
    const opened = rigged([...groups.flat(), id(1, 13)], {}, { opened: [null, "melds", null, null] });
    const again = play(play(opened, 0, { type: "lay", groups }), 0, { type: "discard", tile: id(1, 13) });
    expect(again.result!.deltas[0]).toBe(-200);
    expect(again.result!.notes.map((n) => n.code)).toContain("fromHand");
  });

  it("başkasının perine taş işleyen ya da oradan okey alan elden bitmiş sayılmaz; kendi perine eklemek bozmaz", () => {
    const mine = (seat: number, tiles: number[]) => ({ id: 9, seat, type: "run" as const, tiles, faces: run(3, 9, 3) });
    const finish = (state: YuzBirState) => play(state, 0, { type: "discard", tile: id(1, 13) }).result!;
    const codes = (state: YuzBirState) => finish(state).notes.map((n) => n.code);
    // Rakibin perine işleyerek: −100, "elden bitti" yazılmaz.
    const fits = rigged([...HIGH.flat(), id(3, 12), id(1, 13)], {}, { table: [mine(1, run(3, 9, 3))], nextMeld: 10, opened: [null, "melds", null, null] });
    const opened = play(fits, 0, { type: "lay", groups: HIGH });
    const added = play(opened, 0, { type: "add", tile: id(3, 12), meld: 9, end: "end" });
    expect(finish(added).deltas[0]).toBe(-100);
    expect(codes(added)).not.toContain("fromHand");
    // Rakibin perindeki okeyi alıp kendi perinde kullanarak: yine −100.
    const wild = [id(3, 9), OKEY, id(3, 11)];
    const swapped = play(play(rigged([...HIGH.flat(), id(3, 10), id(0, 2), id(0, 3), id(1, 13)], {}, { table: [mine(1, wild)], nextMeld: 10, opened: [null, "melds", null, null] }), 0, { type: "lay", groups: HIGH }), 0, { type: "swap", tile: id(3, 10), meld: 9 });
    const laid = play(swapped, 0, { type: "lay", groups: [[id(0, 2), id(0, 3), OKEY]] });
    expect(finish(laid).deltas[0]).toBe(-100);
    expect(codes(laid)).not.toContain("fromHand");
    // Aynı turda parça parça ama hep kendi perleri: elden bitme.
    const own = play(rigged([...HIGH.flat(), id(3, 7), ...run(2, 1, 3), id(1, 13)]), 0, { type: "lay", groups: HIGH });
    const meld = own.table.find((m) => m.tiles.includes(id(3, 6)))!;
    const both = play(play(own, 0, { type: "add", tile: id(3, 7), meld: meld.id, end: "end" }), 0, { type: "lay", groups: [run(2, 1, 3)] });
    expect(finish(both).deltas[0]).toBe(-200);
    expect(codes(both)).toContain("fromHand");
  });

  it("katlamalı: sonraki açan en az bir fazlasıyla açar; kapalıyken 101 yeter", () => {
    for (const rising of [true, false]) {
      const state = play(rigged([...HIGH.flat(), ...JUNK], { rising }), 0, { type: "lay", groups: HIGH });
      expect(state.need).toEqual({ points: rising ? 108 : 101, pairs: 5 });
    }
  });

  it("ortadaki taş bitince el biter: bitiren yok, herkes elindekini yazar", () => {
    const state = rigged([id(0, 3), id(2, 4)], {}, { pile: [], opened: ["melds", null, null, null] });
    const done = play(state, 0, { type: "discard", tile: id(0, 3) });
    expect(done.phase).toBe("roundOver");
    expect(done.result).toMatchObject({ winner: null, deltas: [4, 200, 200, 200] });
  });

  it("el sayısı dolunca en az puanlı kazanır; eşlide takım toplamı", () => {
    const end = (partners: boolean) => {
      const state = rigged([id(3, 13)], { rounds: 1, partners }, { opened: ["melds", "melds", "melds", "melds"], scores: [0, 0, 0, 0] });
      state.hands[1] = [id(0, 1)];
      state.hands[2] = [id(0, 13)];
      state.hands[3] = [id(0, 2)];
      return play(state, 0, { type: "discard", tile: id(3, 13) });
    };
    expect(end(false)).toMatchObject({ phase: "over", winners: [0] });
    expect(end(true)).toMatchObject({ phase: "over", winners: [0, 2] });
  });

  it("görüş başkasının elini, desteyi ve rastgeleliği sızdırmaz", () => {
    const { state } = playOut(yuzBirGame, { rules: RULES, players: 4, seed: 11, levels: ["medium"], rounds: 1, check: (s: YuzBirState) => {
      if (s.eventId % 7 !== 0) return;
      expectNoLeak(yuzBirGame, s, (copy: YuzBirState, seat) => {
        copy.pile.reverse();
        copy.rng ^= 0xabcdef;
        const other = (seat + 1) % 4;
        const [a, b] = [copy.hands[other]!, copy.pile];
        if (b.length > 0) [a[0], b[0]] = [b[0]!, a[0]!];
      });
    } });
    expect(state.phase).toBe("roundOver");
  });

  it("botlarla yüzlerce el: taşlar korunur, oyun biter, puanlar tutar (bütün ayarlarla)", () => {
    const variants: Partial<YuzBirRules>[] = [{}, { rising: true }, { partners: true }, { tilePenalty: false }, { rising: true, partners: true }];
    let opened = 0;
    let hands = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const rules = { ...RULES, rounds: 3, ...variants[seed % variants.length]! };
      const { state } = playOut(yuzBirGame, {
        rules,
        players: 4,
        seed,
        levels: ["easy", "medium", "hard"],
        check: (s: YuzBirState) => {
          checkTiles(s);
          if (s.phase === "play") expect(s.hands.every((h) => h.length > 0)).toBe(true);
          if (s.result) {
            hands += 4;
            opened += s.opened.filter((o) => o !== null).length;
          }
        },
      });
      expect(state.round).toBe(2);
      expect(state.winners!.length).toBeGreaterThan(0);
      // Ayar kapalıyken yalnız okey kaptırma cezası (100) kalır.
      if (!rules.tilePenalty) expect(state.fines.every((f: number) => f % 100 === 0)).toBe(true);
    }
    // Botlar gerçekten açıyor.
    expect(opened / hands).toBeGreaterThan(0.5);
  }, 60_000);

  it("hamle ve kural ayrıştırma bozuk veriyi reddeder", () => {
    for (const raw of [null, {}, { type: "lay" }, { type: "lay", groups: [] }, { type: "lay", groups: [[1]] }, { type: "lay", groups: [[1, 999]] }, { type: "add", tile: 1, meld: -1, end: "end" }, { type: "add", tile: 1, meld: 0, end: "x" }, { type: "discard" }, { type: "draw", from: "x" }, { type: "swap", tile: 1 }, { type: "swap", tile: 200, meld: 0 }])
      expect(yuzBirGame.parseMove(raw)).toBeNull();
    expect(parseRules(YUZBIR_FIELDS, { ...RULES, rounds: 4 })).toBeNull();
    expect(faceOf(OKEY, OKEY)).toBe(WILD);
  });
});

describe("101: geri al", () => {
  const table = [{ id: 0, seat: 1, type: "run" as const, tiles: run(0, 7, 3), faces: run(0, 7, 3) }];
  const opened = { table, nextMeld: 1, opened: ["melds", "melds", null, null] as YuzBirState["opened"] };
  const noUndo = ({ events: _e, eventId: _i, undo: _u, undone: _n, ...rest }: YuzBirState) => rest;

  it("işleme, indirme ve açma sırayla geri alınır; masa ve el eski hâline döner", () => {
    const start = rigged([...HIGH.flat(), id(0, 10, 1), ...JUNK.slice(0, 6)], {}, { ...opened, opened: [null, "melds", null, null] });
    expect(viewOf(start).canUndo).toBe(false);
    const open = play(start, 0, { type: "lay", groups: HIGH });
    const added = play(open, 0, { type: "add", tile: id(0, 10, 1), meld: 0, end: "end" });
    expect(added.fromHand).toBe(false);
    checkTiles(added);
    const one = play(added, 0, { type: "undo" });
    expect(noUndo(one)).toEqual(noUndo(open));
    const two = play(one, 0, { type: "undo" });
    expect(noUndo(two)).toEqual(noUndo(start));
    expect(viewOf(two).canUndo).toBe(false);
    expect(() => play(two, 0, { type: "undo" })).toThrow("undo");
  });

  it("katlamalıda sınır, okey almada ceza da geri döner", () => {
    const rising = play(rigged([...HIGH.flat(), ...JUNK], { rising: true }), 0, { type: "lay", groups: HIGH });
    expect(rising.need.points).toBe(108);
    expect(play(rising, 0, { type: "undo" }).need.points).toBe(101);

    const wild = [{ id: 0, seat: 1, type: "run" as const, tiles: [id(0, 7), OKEY, id(0, 9)], faces: run(0, 7, 3) }];
    const start = rigged([id(0, 8), ...JUNK], {}, { ...opened, table: wild, okeyBy: { [OKEY]: 1 } });
    const taken = play(start, 0, { type: "swap", tile: id(0, 8), meld: 0 });
    expect(taken.fines[1]).toBe(100);
    expect(noUndo(play(taken, 0, { type: "undo" }))).toEqual(noUndo(start));
  });

  it("taş atılınca geri alınamaz; bir turda en çok 10 kez", () => {
    let state = rigged([id(0, 10), ...JUNK], {}, opened);
    for (let i = 0; i < 10; i++) state = play(play(state, 0, { type: "add", tile: id(0, 10), meld: 0, end: "end" }), 0, { type: "undo" });
    state = play(state, 0, { type: "add", tile: id(0, 10), meld: 0, end: "end" });
    expect(viewOf(state).canUndo).toBe(false);
    expect(() => play(state, 0, { type: "undo" })).toThrow("undo");
    const next = play(state, 0, { type: "discard", tile: JUNK[0]! });
    expect([next.undo, next.undone]).toEqual([[], 0]);
  });

  it("bu alan eklenmeden kaydedilmiş oyun sürer", () => {
    const old = rigged([id(0, 10), ...JUNK], {}, opened) as Partial<YuzBirState>;
    delete old.undo;
    delete old.undone;
    expect(viewOf(old as YuzBirState).canUndo).toBe(false);
    expect(viewOf(play(old as YuzBirState, 0, { type: "add", tile: id(0, 10), meld: 0, end: "end" })).canUndo).toBe(true);
  });
});

describe("101: okeyle yan yana duran taş yere işler", () => {
  const meld = (tiles: number[], at = 0) => ({ id: at, seat: 1, type: "run" as const, tiles, faces: tiles });
  const yellow = meld(run(0, 7, 3));

  it("7-8-9'a okey ile 11: okey 10 olur; yazılış sırası önemli değil; başa da işler", () => {
    const steps = [{ tile: OKEY, end: "end" }, { tile: id(0, 11), end: "end" }];
    expect(chainOnto(yellow, [OKEY, id(0, 11)], OKEY)).toEqual(steps);
    expect(chainOnto(yellow, [id(0, 11), OKEY], OKEY)).toEqual(steps);
    expect(chainOnto(yellow, [id(0, 5), OKEY], OKEY)).toEqual([{ tile: OKEY, end: "start" }, { tile: id(0, 5), end: "start" }]);
    // Aynı uca bir turda en çok 2 taş: 10, okey ve 12 birlikte gitmez.
    expect(chainOnto(yellow, [id(0, 10), OKEY, id(0, 12)], OKEY)).toBeNull();
    expect(chainOnto({ ...yellow, added: { start: 0, end: 1 } }, [OKEY, id(0, 11)], OKEY)).toBeNull();
  });

  it("okey boşa gitmez: kendi işleyen taşa, başka renge, 13'ten sonraya okey konmaz", () => {
    expect(chainOnto(yellow, [OKEY, id(0, 10)], OKEY)).toBeNull();
    expect(chainOnto(yellow, [OKEY, id(2, 11)], OKEY)).toBeNull();
    expect(chainOnto(meld(run(0, 11, 3)), [OKEY, id(0, 1)], OKEY)).toBeNull();
    expect(chainOnto(yellow, [id(0, 11), id(0, 12)], OKEY)).toBeNull();
  });

  it("grubun içinden işleyen parça bulunur; elde bir taş kalır", () => {
    const table = [meld(run(2, 8, 3)), { ...yellow, id: 1 }];
    const groups = [[id(3, 2)], [OKEY, id(0, 11), id(3, 8)]];
    expect(rackChains(table, groups, OKEY, 5)).toMatchObject([{ meld: { id: 1 }, steps: [{ tile: OKEY }, { tile: id(0, 11) }] }]);
    expect(rackChains(table, [[OKEY, id(0, 11)]], OKEY, 2)).toEqual([]);
  });
});

describe("101: bir turda işleme sınırı", () => {
  const seq = { id: 5, seat: 1, type: "run" as const, tiles: run(0, 6, 3), faces: run(0, 6, 3) };
  const start = (hand: number[], patch: Partial<YuzBirState> = {}) => rigged(hand, {}, { opened: ["melds", null, null, null], table: [seq], nextMeld: 6, ...patch });
  const add = (state: YuzBirState, n: number, end: "start" | "end") => play(state, 0, { type: "add", tile: id(0, n), meld: 5, end });
  const hand = [id(0, 3), id(0, 4), id(0, 5), id(0, 9), id(0, 10), id(0, 11), id(3, 2)];

  it("aynı uca en çok 2, iki uca toplam en çok 3", () => {
    const two = add(add(start(hand), 9, "end"), 10, "end");
    expect(() => add(two, 11, "end")).toThrow("fit");
    expect(limitReached(two.table[0]!, id(0, 11), OKEY)).toBe(true);
    expect(limitReached(two.table[0]!, id(3, 2), OKEY)).toBe(false);
    // Okey de dolu uca konmaz, öbür uca konur.
    expect(placesFor(two.table[0]!, OKEY, OKEY)).toEqual(["start"]);
    const three = add(two, 5, "start");
    expect(() => add(three, 4, "start")).toThrow("fit");
    expect(placesFor(three.table[0]!, OKEY, OKEY)).toEqual([]);
    // Başka per ayrı sayılır.
    const other = { ...seq, id: 9, tiles: run(0, 6, 3, 1), faces: run(0, 6, 3) };
    expect(placesFor(other, id(0, 5, 1), OKEY)).toEqual(["start"]);
  });

  it("geri alınca hak geri gelir; taş atılınca sayım baştan başlar", () => {
    const two = add(add(start(hand), 9, "end"), 10, "end");
    const back = play(two, 0, { type: "undo" });
    expect(placesFor(back.table[0]!, id(0, 10), OKEY)).toEqual(["end"]);
    const next = play(two, 0, { type: "discard", tile: id(3, 2) });
    expect(next.table[0]).not.toHaveProperty("added");
    expect(placesFor(next.table[0]!, id(0, 11), OKEY)).toEqual(["end"]);
  });

  it("sınır yüzünden işlenemeyen taşı atmak cezasız; işlenebilen taşı atmak cezalı", () => {
    const two = add(add(start(hand), 9, "end"), 10, "end");
    expect(discardFine(viewOf(two), id(0, 11))).toBeNull();
    expect(discardFine(viewOf(two), id(0, 5))).toBe("fits");
    expect(play(two, 0, { type: "discard", tile: id(0, 11) }).fines[0]).toBe(0);
  });

  it("yerdeki okeyi almak sayılmaz", () => {
    const wild = { ...seq, tiles: [id(0, 6), OKEY, id(0, 8)] };
    const two = add(add(start([...hand, id(0, 7)], { table: [wild] }), 9, "end"), 10, "end");
    const taken = play(two, 0, { type: "swap", tile: id(0, 7), meld: 5 });
    expect(taken.hands[0]).toContain(OKEY);
    expect(taken.table[0]!.added).toEqual({ start: 0, end: 2 });
    expect(add(taken, 5, "start").table[0]!.tiles).toHaveLength(6);
  });

  it("bot sınırı aşmaz: iki uca uyan dört taştan üçünü işler", () => {
    let state = start([id(0, 4), id(0, 5), id(0, 9), id(0, 10), id(3, 2), id(2, 13)]);
    let adds = 0;
    while (state.turn === 0) {
      const move = yuzBirGame.decide(viewOf(state), "hard", () => 0.5);
      if (move.type === "add") adds++;
      state = play(state, 0, move);
    }
    expect(adds).toBe(3);
    expect(state.fines[0]).toBe(0);
  });
});
