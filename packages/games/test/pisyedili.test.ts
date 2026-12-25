import type { CardId } from "@king/engine";
import { describe, expect, it } from "vitest";
import { IllegalMove, defaultRules } from "../src/core";
import { pisYediliGame, type PisYediliState } from "../src/pisyedili/game";
import { PIS_YEDILI_FIELDS, penalty, playable, type PisYediliRules } from "../src/pisyedili/view";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<PisYediliRules>(PIS_YEDILI_FIELDS);

function at(set: Partial<PisYediliState>, rules: Partial<PisYediliRules> = {}, players = 3): PisYediliState {
  const base = pisYediliGame.create({ ...RULES, ...rules }, players, 5);
  // Kurulan ellerde tek kartı olan "Tek" demiş sayılır (sınanan kural o değilse).
  return { ...base, turn: 0, said: Array.from({ length: players }, () => true), discards: ["H9"], suit: "H", pending: 0, drawn: null, ...set };
}
const go = (s: PisYediliState, move: Parameters<typeof pisYediliGame.apply>[2]) => pisYediliGame.apply(s, s.turn, move);

function checkCards(state: PisYediliState): void {
  const all = [...state.deck, ...state.discards, ...state.hands.flat()];
  expect(all).toHaveLength(52);
  expect(new Set(all).size).toBe(52);
}

describe("pis yedili", () => {
  it("dağıtım: herkese 7 (ayarla 5), açılan kart özel değil", () => {
    const state = pisYediliGame.create(RULES, 4, 2);
    checkCards(state);
    expect(state.hands.map((h) => h.length)).toEqual([7, 7, 7, 7]);
    expect(["7", "8", "10", "11", "14"]).not.toContain(state.discards[0]!.slice(1));
    expect(pisYediliGame.create({ ...RULES, handSize: 5 }, 2, 2).hands[0]).toHaveLength(5);
  });

  it("aynı renk ya da aynı sayı atılır; vale her zaman, rengi seçer", () => {
    const state = at({ hands: [["H3", "S9", "C4", "D11"], ["S2"], ["C2"]] });
    expect(playable(pisYediliGame.viewFor(state, 0)).sort()).toEqual(["D11", "H3", "S9"]);
    expect(() => go(state, { type: "play", card: "C4" })).toThrow(IllegalMove);
    expect(() => go(state, { type: "play", card: "D11" })).toThrow(IllegalMove);
    const jack = go(state, { type: "play", card: "D11", suit: "C" });
    expect(jack).toMatchObject({ suit: "C", turn: 1 });
  });

  it("7: sıradaki 3 çeker ya da 7 ile karşılık verir, ceza birikir; ayar kapalıyken karşılık yok", () => {
    let state = at({ hands: [["H7", "S3"], ["S7", "S5"], ["C2", "C3"]], deck: ["D2", "D3", "D4", "D5", "D6", "D8", "D9"] });
    state = go(state, { type: "play", card: "H7" });
    expect(state.pending).toBe(3);
    expect(playable(pisYediliGame.viewFor(state, 1))).toEqual(["S7"]);
    state = go(state, { type: "play", card: "S7" });
    expect(state).toMatchObject({ pending: 6, turn: 2 });
    state = go(state, { type: "draw" });
    expect(state.hands[2]).toHaveLength(8);
    expect(state).toMatchObject({ pending: 0, turn: 0 });

    const strict = go(at({ hands: [["H7", "S3"], ["S7", "S5"], ["C2"]], deck: ["D2", "D3", "D4"] }, { stackSevens: false, sevenDraw: 2 }), { type: "play", card: "H7" });
    expect(strict.pending).toBe(2);
    expect(playable(pisYediliGame.viewFor(strict, 1))).toEqual([]);
  });

  it("8 sıradakini atlatır; ayar kapalıyken atlatmaz", () => {
    const hands = [["H8", "S3"], ["S2"], ["C2"]] as CardId[][];
    expect(go(at({ hands }), { type: "play", card: "H8" }).turn).toBe(2);
    expect(go(at({ hands }, { eightSkips: false }), { type: "play", card: "H8" }).turn).toBe(1);
  });

  it("10 yönü değiştirir; iki kişide etkisi yok", () => {
    const hands = [["H10", "S3"], ["S10", "S2"], ["S5", "C2"]] as CardId[][];
    const left = go(at({ hands }), { type: "play", card: "H10", tek: true });
    expect(left).toMatchObject({ turn: 2, dir: -1 });
    expect(left.events.some((e) => e.type === "reverse")).toBe(true);
    // Ters yönde 8 de o yönde atlatır; ikinci 10 yönü düzeltir.
    expect(go(at({ hands: [["H8", "S3"], ["S2"], ["C2"]], dir: -1 }), { type: "play", card: "H8" }).turn).toBe(1);
    expect(go(at({ hands, turn: 1, dir: -1, discards: ["S9"], suit: "S" }), { type: "play", card: "S10" })).toMatchObject({ turn: 2, dir: 1 });
    const two = go(at({ hands: [["H10", "S3"], ["S2"]] }, {}, 2), { type: "play", card: "H10" });
    expect(two).toMatchObject({ turn: 1, dir: 1 });
    expect(pisYediliGame.next({ ...left, phase: "roundOver" }).dir).toBe(1);
  });

  it("as: diğer herkes 1 kart çeker, atan bir daha oynar; asla biterse el hemen biter", () => {
    const state = go(at({ hands: [["H14", "H3", "C4"], ["S2"], ["C2"]], deck: ["D2", "D3", "D4"] }), { type: "play", card: "H14" });
    expect(state).toMatchObject({ turn: 0, hands: [["H3", "C4"], ["S2", "D2"], ["C2", "D3"]], deck: ["D4"], drawn: null });
    // Çeken yine tek karta inerse "Tek"i yeniden söylemeli.
    expect(state.said).toEqual([true, false, false]);
    expect(playable(pisYediliGame.viewFor(state, 0))).toEqual(["H3"]);
    const end = go(at({ hands: [["H14"], ["S2"], ["C2"]] }), { type: "play", card: "H14" });
    expect(end).toMatchObject({ phase: "roundOver", result: { winner: 0, deltas: [0, 2, 2] } });
  });

  it("Tek demeyen son kartıyla bitiremez, kart çeker; diyen bitirir", () => {
    const start = at({ hands: [["H3", "H4"], ["H2", "H5", "H6"], ["C2", "C3"]], deck: ["S2", "S4", "H12", "S5"] });
    const silent = go(start, { type: "play", card: "H3" });
    expect(silent.said![0]).toBe(false);
    const mine = { ...silent, turn: 0 };
    expect(playable(pisYediliGame.viewFor(mine, 0))).toEqual([]);
    expect(() => go(mine, { type: "play", card: "H4" })).toThrow(IllegalMove);
    // Çeker; çektiği uyarsa atabilir ama yine "Tek" demesi gerekir.
    const drew = go({ ...mine, deck: ["H12"] }, { type: "draw" });
    expect(drew).toMatchObject({ turn: 0, drawn: "H12" });
    expect(go(drew, { type: "play", card: "H12", tek: true }).said![0]).toBe(true);

    const told = go(start, { type: "play", card: "H3", tek: true });
    expect(pisYediliGame.viewFor(told, 1).said).toEqual([true, true, true]);
    expect(told.events.at(-1)).toMatchObject({ type: "tek", seat: 0 });
    expect(go({ ...told, turn: 0 }, { type: "play", card: "H4" }).result!.winner).toBe(0);
    // Ayar gelmeden önce kayıtlı el "Tek" aramaz.
    const old = at({ hands: [["H4"], ["S2"], ["C2"]] });
    delete old.said;
    delete old.dir;
    expect(go(old, { type: "play", card: "H4" }).result!.winner).toBe(0);
  });

  it("çekilen kart oynanabiliyorsa oynanır ya da pas; oynanamıyorsa sıra geçer", () => {
    const drew = go(at({ hands: [["C3"], ["S2"], ["C2"]], deck: ["H4", "C9"] }), { type: "draw" });
    expect(drew).toMatchObject({ drawn: "H4", turn: 0 });
    expect(playable(pisYediliGame.viewFor(drew, 0))).toEqual(["H4"]);
    expect(() => go(drew, { type: "play", card: "C3" })).toThrow(IllegalMove);
    expect(go(drew, { type: "pass" })).toMatchObject({ drawn: null, turn: 1 });
    const miss = go(at({ hands: [["C3"], ["S2"], ["C2"]], deck: ["C5"] }), { type: "draw" });
    expect(miss).toMatchObject({ drawn: null, turn: 1, lacking: [["H"], [], []] });
  });

  it("gizli bilgi: elinde uyan kart olsa da (blöf) çeken için aynı şey yazılır", () => {
    // H5 atılabilirdi ama oyuncu çekti: masada yalnız "kupa istenirken çekti" görünür.
    const bluff = go(at({ hands: [["H5", "C3"], ["S2"], ["C2"]], deck: ["C5"] }), { type: "draw" });
    expect(bluff.lacking).toEqual([["H"], [], []]);
  });

  it("deste ve yığın tükenip herkes bir tur atamadan geçerse el kilitlenir: herkes elindekini yazar", () => {
    let state = at({ hands: [["C3"], ["S2"], ["D4"]], deck: [], discards: ["H9"] });
    state = go(state, { type: "draw" });
    expect(state).toMatchObject({ phase: "play", turn: 1 });
    state = go(state, { type: "draw" });
    state = go(state, { type: "draw" });
    expect(state.phase).toBe("roundOver");
    expect(state.result).toMatchObject({ winner: null, deltas: [3, 2, 4], notes: [{ code: "blocked" }] });
  });

  it("101 cezaya tam ulaşınca oyun biter", () => {
    const over = go(at({ hands: [["H3"], ["S9"], ["C2"]], scores: [0, 92, 0] }), { type: "play", card: "H3" });
    expect(over.scores[1]).toBe(101);
    expect(over.phase).toBe("over");
  });

  it("deste biterse atılanlar karılır", () => {
    const state = go(at({ hands: [["C3"], ["S2"], ["C2"]], deck: [], discards: ["D4", "D5", "H9"] }), { type: "draw" });
    expect(state.discards).toEqual(["H9"]);
    expect(state.deck.length + state.hands[0]!.length).toBe(3);
  });

  it("eli bitiren kazanır; diğerlerine eldeki kart cezası; vale ya da 7 ile bitince iki kat", () => {
    expect((["S14", "S11", "S13", "S9"] as CardId[]).map(penalty)).toEqual([11, 25, 10, 9]);
    const end = go(at({ hands: [["H3"], ["S14", "S9"], ["C11"]] }), { type: "play", card: "H3" });
    expect(end).toMatchObject({ phase: "roundOver", result: { winner: 0, deltas: [0, 20, 25] } });
    // El bitince eller açılır (ceza sayılabilsin); oyun sürerken kapalı.
    expect(pisYediliGame.viewFor(end, 0).revealed).toEqual([[], ["S14", "S9"], ["C11"]]);
    expect(pisYediliGame.viewFor(at({ hands: [["H3"], ["S14"], ["C11"]] }), 0).revealed).toBeNull();
    const doubled = go(at({ hands: [["D11"], ["S14", "S9"], ["C11"]] }), { type: "play", card: "D11", suit: "S" });
    expect(doubled.result!.deltas).toEqual([0, 40, 50]);
    const over = go(at({ hands: [["H3"], ["S14", "S9"], ["C11"]], scores: [0, 90, 10] }), { type: "play", card: "H3" });
    expect(over).toMatchObject({ phase: "over", winners: [0] });
  });

  it.each([2, 3, 4])("%i kişi botlarla oyun biter, kartlar korunur", (players) => {
    for (let seed = 1; seed <= 6; seed++) playOut(pisYediliGame, { rules: { ...RULES, target: 51 }, players, seed, levels: ["hard", "easy", "medium", "easy"], check: checkCards });
  });

  it("görüş başkasının elini ve desteyi sızdırmaz; çekilen kartı yalnız çeken görür", () => {
    const state = go(at({ hands: [["C3"], ["S2"], ["C2"]], deck: ["H4", "C9"] }), { type: "draw" });
    expect(pisYediliGame.viewFor(state, 1).drawn).toBeNull();
    expectNoLeak(pisYediliGame, pisYediliGame.create(RULES, 3, 4), (copy: PisYediliState, seat) => {
      copy.rng ^= 99;
      const others = [0, 1, 2].filter((s) => s !== seat);
      const pool = [...others.flatMap((s) => copy.hands[s]!), ...copy.deck].reverse();
      for (const s of others) copy.hands[s] = pool.splice(0, 7);
      copy.deck = pool;
    });
  });

  it("ağdan gelen hamle okunur", () => {
    expect(pisYediliGame.parseMove({ type: "play", card: "S11", suit: "H" })).toEqual({ type: "play", card: "S11", suit: "H" });
    expect(pisYediliGame.parseMove({ type: "play", card: "S11", suit: "X" })).toBeNull();
    expect(pisYediliGame.parseMove({ type: "play", card: "S5", tek: true })).toEqual({ type: "play", card: "S5", tek: true });
    expect(pisYediliGame.parseMove({ type: "play", card: "S5", tek: 1 })).toBeNull();
    expect(pisYediliGame.parseMove({ type: "pass" })).toEqual({ type: "pass" });
  });
});
