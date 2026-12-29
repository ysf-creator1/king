import { CLASSIC_RULES, CONTRACT_KINDS, apply, createGame, createRandom, legalCards, viewFor, type CardId, type ContractKind, type PlayerView, type Seat } from "@king/engine";
import { describe, expect, it } from "vitest";
import { DIFFICULTIES, createExpertPolicy, easyPolicy, hardPolicy, isBlunder, mediumPolicy, policyFor, withoutBlunders, type CardPolicy } from "../src/index.js";
import { bestTrump } from "../src/contractChoice.js";

const ANY = { ...CLASSIC_RULES, firstHandsPenaltyOnly: 0, misdealIfWeakTrumpHand: false, firstSelector: "manual" } as const;

function view(contract: ContractKind, hand: CardId[], plays: [Seat, CardId][] = [], over: Partial<PlayerView> = {}): PlayerView {
  const base = viewFor(createGame(CLASSIC_RULES, { seed: 1, firstSelector: 0 }).state, 0);
  return { ...base, phase: "play", turn: 0, contract, trump: null, hand, heartsBroken: true, currentTrick: { leader: plays[0]?.[0] ?? 0, plays: plays.map(([seat, card]) => ({ seat, card })) }, ...over };
}
const fine = (v: PlayerView, legal: CardId[] = [...v.hand]) => withoutBlunders(v, legal);

describe("temel hata süzgeci", () => {
  it("Rıfkı'da kupa papazıyla, Kız'da kızla açılmaz", () => {
    expect(fine(view("rifki", ["H13", "S9", "D4"]))).toEqual(["S9", "D4"]);
    expect(fine(view("kiz", ["S12", "S9"]))).toEqual(["S9"]);
  });

  it("El Almaz'da küçük varken As ve papazla açılmaz; hepsi büyükse serbest", () => {
    expect(fine(view("elAlmaz", ["S14", "D13", "C5"]))).toEqual(["C5"]);
    expect(fine(view("elAlmaz", ["S14", "D13"]))).toEqual(["S14", "D13"]);
  });

  it("kozda As çıkmadan papazla açılmaz; As bende ya da çıkmışsa açılır", () => {
    const koz = { trump: "C" } as const;
    expect(fine(view("koz", ["S13", "D4"], [], koz))).toEqual(["D4"]);
    expect(fine(view("koz", ["S13", "S14", "D4"], [], koz))).toEqual(["S13", "S14", "D4"]);
    const gone = [{ leader: 1, winner: 1, plays: [{ seat: 1, card: "S14" }, { seat: 2, card: "S3" }, { seat: 3, card: "S5" }, { seat: 0, card: "S2" }] }] as unknown as PlayerView["trickHistory"];
    expect(fine(view("koz", ["S13", "D4"], [], { ...koz, trickHistory: gone }))).toEqual(["S13", "D4"]);
  });

  it("son sırada: kozda alınabilen el bırakılmaz, cezada belli ceza alınmaz", () => {
    const three = (a: CardId, b: CardId, c: CardId): [Seat, CardId][] => [[1, a], [2, b], [3, c]];
    expect(fine(view("koz", ["S14", "S2"], three("S9", "S4", "S10"), { trump: "C" }))).toEqual(["S14"]);
    expect(fine(view("elAlmaz", ["S14", "S2"], three("S9", "S4", "S10")))).toEqual(["S2"]);
    expect(fine(view("kiz", ["S14", "S2"], three("S9", "D12", "S10")))).toEqual(["S2"]);
    // Ceza yoksa eli almak serbest (büyük kart erir).
    expect(fine(view("kiz", ["S14", "S2"], three("S9", "S4", "S10")))).toEqual(["S14", "S2"]);
  });
});

/** Seviyenin oynadığı bütün ellerde süzgecin hata saydığı hamlelerin payı (hatasız seçenek varken). */
function blunderShare(policy: CardPolicy, deals: number, kinds: readonly ContractKind[], least = 20): number {
  let bad = 0;
  let all = 0;
  for (const contract of kinds)
    for (let d = 0; d < deals; d++) {
      const selector = (d % 4) as Seat;
      let state = createGame(ANY, { seed: 9000 + d * 7919, firstSelector: selector }).state;
      state = apply(state, { type: "selectContract", seat: selector, contract, trump: contract === "koz" ? bestTrump(state.hands[selector]).trump : null }).state;
      const rng = createRandom(d + 1);
      while (state.phase === "play") {
        const seat = state.turn!;
        const legal = legalCards(state, seat);
        const v = viewFor(state, seat);
        const card = policy.chooseCard(v, legal, rng);
        const flawed = legal.filter((c) => isBlunder(v, c, legal));
        if (flawed.length > 0 && flawed.length < legal.length) {
          all++;
          if (flawed.includes(card)) bad++;
        }
        state = apply(state, { type: "playCard", seat, card }).state;
      }
    }
  expect(all).toBeGreaterThan(least);
  return bad / all;
}

describe("seviyeler temel hata yapmaz", () => {
  it("Kolay ve Orta hiç yapmaz", () => {
    expect(blunderShare(easyPolicy, 40, CONTRACT_KINDS)).toBe(0);
    expect(blunderShare(mediumPolicy, 40, CONTRACT_KINDS)).toBe(0);
  });

  it("Zor hesapla varır: Rıfkı ve Kız'da kendi cezasıyla, kozda As çıkmadan papazla neredeyse hiç açmaz", () => {
    expect(blunderShare(hardPolicy, 80, ["rifki"])).toBeLessThan(0.05);
    expect(blunderShare(hardPolicy, 80, ["kiz", "koz"])).toBeLessThan(0.1);
  });

  it("Ekstra zor da: kupa papazını elinden kaçırmaz", () => {
    expect(blunderShare(createExpertPolicy({ samples: 12, selectionSamples: 6, timeBudgetMs: 0 }), 20, ["rifki"], 8)).toBeLessThan(0.1);
  }, 60_000);

  it("süzgeç yasal kart dışına çıkmaz ve hiç boş dönmez", () => {
    const v = view("rifki", ["H13"]);
    expect(withoutBlunders(v, ["H13"])).toEqual(["H13"]);
    for (const d of DIFFICULTIES) expect(policyFor(d).chooseCard(v, ["H13"], () => 0)).toBe("H13");
  });
});
