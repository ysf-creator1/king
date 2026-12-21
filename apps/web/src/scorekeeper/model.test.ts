import { CLASSIC_RULES as ENGINE_CLASSIC, createRandom, handUnits, type PerSeat, type Seat, type TableRules } from "@king/engine";
import { describe, expect, it } from "vitest";
import {
  bumpCount,
  canDeleteHand,
  checkCounts,
  commitDraft,
  contractChips,
  createSession,
  deleteHand,
  draftFor,
  draftProblem,
  exportSessions,
  highlights,
  isFinished,
  kingMade,
  linesOf,
  maxCount,
  mergeSessions,
  newDraft,
  parseExport,
  pickContract,
  ranking,
  rightsOf,
  totals,
  winners,
  zeroSumCheck,
  type CalcSession,
  type Draft,
} from "./model";

const PLAYERS: PerSeat<string> = ["Ali", "Burak", "Ceren", "Deniz"];

/** Bu testler kozun 2. elden açık olduğunu varsayar (Klasik: ilk 4 el yalnız ceza). */
const CLASSIC_RULES: TableRules = { ...ENGINE_CLASSIC, firstHandsPenaltyOnly: 1 };

function session(rules: TableRules = CLASSIC_RULES, firstSelector: Seat = 0): CalcSession {
  return createSession({ id: "s1", name: "Cuma King gecesi", players: PLAYERS, rules, firstSelector, now: 1 });
}

function withCounts(draft: Draft, counts: PerSeat<number>): Draft {
  return { ...draft, counts };
}

/** Rastgele ama geçerli bir el girer: izinli bir kontrat, toplamı tutan sayılar. */
function randomHand(s: CalcSession, rng: ReturnType<typeof createRandom>): CalcSession {
  let draft = newDraft(s);
  const chips = contractChips(s, s.hands.length, draft.selector).filter((c) => c.enabled);
  expect(chips.length).toBeGreaterThan(0);
  const pick = chips[Math.floor(rng() * chips.length)]!;
  draft = pickContract(draft, pick.kind);
  if (pick.kind === "koz") draft = { ...draft, trump: "S" };
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < handUnits(pick.kind); i++) counts[Math.floor(rng() * 4)]!++;
  draft = withCounts(draft, counts as unknown as PerSeat<number>);
  expect(draftProblem(s, draft)).toBeNull();
  return commitDraft(s, draft, s.updatedAt + 1);
}

describe("Hesaplayıcı: el girişi", () => {
  it("doğrulama: toplam kontratın birimine eşit olmalı", () => {
    expect(checkCounts("kiz", [1, 2, 0, 1])).toEqual({ sum: 4, need: 4, ok: true });
    expect(checkCounts("kiz", [1, 2, 0, 0]).ok).toBe(false);
    expect(checkCounts("kupa", [13, 0, 0, 0]).ok).toBe(true);
    expect(checkCounts("erkek", [3, 3, 3, 0]).ok).toBe(false);
    expect(checkCounts("sonIki", [1, 1, 0, 0]).ok).toBe(true);
    expect(checkCounts("rifki", [0, 0, 1, 0]).ok).toBe(true);
    expect(checkCounts("rifki", [0, 0, 0, 0]).ok).toBe(false);
  });

  it("eksik ya da fazla girişte kayıt yapılmaz", () => {
    const s = session();
    const draft = withCounts(pickContract(newDraft(s), "kiz"), [1, 1, 1, 0]);
    expect(draftProblem(s, draft)).toBe("counts");
    expect(commitDraft(s, draft, 2)).toBe(s);
  });

  it("kontrat seçilmeden kayıt yapılmaz; koz rengi gerekmez", () => {
    const s = commitDraft(session(), withCounts(pickContract(newDraft(session()), "kupa"), [13, 0, 0, 0]), 2);
    expect(draftProblem(s, newDraft(s))).toBe("noContract");
    const koz = withCounts(pickContract(newDraft(s), "koz"), [4, 3, 3, 3]);
    expect(draftProblem(s, koz)).toBeNull();
    expect(commitDraft(s, koz, 3).hands[1]!.trump).toBeNull();
  });

  it("−/+ sayıyı 0 ile kontratın toplamı arasında tutar; kontrat değişince sıfırlanır", () => {
    let d = pickContract(newDraft(session()), "rifki");
    d = bumpCount(d, 2, 1);
    d = bumpCount(d, 2, 1);
    expect(d.counts).toEqual([0, 0, 1, 0]);
    d = bumpCount(d, 1, -1);
    expect(d.counts).toEqual([0, 0, 1, 0]);
    expect(pickContract(d, "kupa").counts).toEqual([0, 0, 0, 0]);
  });

  it("toplam kontratın birimini aşamaz: diğerlerinin girdiği düşülür", () => {
    let d = pickContract(newDraft(session()), "kiz");
    d = bumpCount(bumpCount(bumpCount(d, 0, 1), 0, 1), 1, 1);
    d = bumpCount(d, 2, 1);
    expect(d.counts).toEqual([2, 1, 1, 0]);
    expect(bumpCount(d, 3, 1).counts).toEqual([2, 1, 1, 0]);
    expect(bumpCount(d, 0, 1).counts).toEqual([2, 1, 1, 0]);
    expect(maxCount(d, 3)).toBe(0);
    expect(maxCount(bumpCount(d, 0, -1), 3)).toBe(1);
  });

  it("puan anında hesaplanır: birim × birim puan", () => {
    const s = commitDraft(session(), withCounts(pickContract(newDraft(session()), "kiz"), [1, 2, 0, 1]), 2);
    expect(totals(s)).toEqual([-100, -200, 0, -100]);
  });

  it("seçen otomatik ilerler, elle değiştirilebilir", () => {
    let s = session(CLASSIC_RULES, 2);
    expect(newDraft(s).selector).toBe(2);
    s = commitDraft(s, withCounts(pickContract(newDraft(s), "kupa"), [13, 0, 0, 0]), 2);
    expect(newDraft(s).selector).toBe(3);
    const d = { ...withCounts(pickContract(newDraft(s), "kiz"), [4, 0, 0, 0]), selector: 1 as Seat };
    s = commitDraft(s, d, 3);
    expect(s.hands[1]!.selector).toBe(1);
    expect(newDraft(s).selector).toBe(2);
  });
});

describe("Hesaplayıcı: haklar", () => {
  it("ilk el ceza: koz kilitli ve nedeni yazılı", () => {
    const chips = contractChips(session(), 0, 0);
    expect(chips.find((c) => c.kind === "koz")).toMatchObject({ enabled: false, blocked: "penaltyOnly", used: 0, limit: 8 });
    expect(chips.filter((c) => c.enabled).map((c) => c.kind)).toEqual(["elAlmaz", "kupa", "erkek", "kiz", "sonIki", "rifki"]);
  });

  it("bir ceza 2 kez oynanınca herkes için kilitlenir (2/2)", () => {
    let s = session();
    for (let i = 0; i < 2; i++) s = commitDraft(s, withCounts(pickContract(newDraft(s), "kupa"), [13, 0, 0, 0]), i + 2);
    const chip = contractChips(s, 2, newDraft(s).selector).find((c) => c.kind === "kupa")!;
    expect(chip).toMatchObject({ used: 2, limit: 2, enabled: false, blocked: "used" });
  });

  it("ceza hakkı biten oyuncu ceza seçemez, koz hakkı biten koz seçemez", () => {
    let s = session();
    const kinds = ["elAlmaz", "kupa", "erkek"] as const;
    for (const kind of kinds) {
      const d = { ...withCounts(pickContract(newDraft(s), kind), [kind === "erkek" ? 8 : 13, 0, 0, 0]), selector: 0 as Seat };
      s = commitDraft(s, d, s.updatedAt + 1);
    }
    expect(rightsOf(s, 0)).toEqual({ penaltiesLeft: 0, trumpsLeft: 2 });
    const chips = contractChips(s, s.hands.length, 0);
    expect(chips.find((c) => c.kind === "kiz")).toMatchObject({ enabled: false, blocked: "noPenaltyLeft" });
    expect(chips.find((c) => c.kind === "koz")!.enabled).toBe(true);
    for (let i = 0; i < 2; i++) {
      const d = { ...withCounts(pickContract(newDraft(s), "koz"), [13, 0, 0, 0]), selector: 0 as Seat, trump: "C" as const };
      s = commitDraft(s, d, s.updatedAt + 1);
    }
    expect(contractChips(s, s.hands.length, 0).find((c) => c.kind === "koz")).toMatchObject({ enabled: false, blocked: "noTrumpLeft" });
  });

  it("düzenlenen el kendi hakkını geri alır", () => {
    let s = session();
    s = commitDraft(s, withCounts(pickContract(newDraft(s), "kupa"), [13, 0, 0, 0]), 2);
    s = commitDraft(s, withCounts(pickContract(newDraft(s), "kupa"), [0, 13, 0, 0]), 3);
    const editing = draftFor(s, 1);
    expect(contractChips(s, 1, editing.selector, 1).find((c) => c.kind === "kupa")).toMatchObject({ enabled: true, used: 1 });
    const changed = withCounts(pickContract(editing, "kiz"), [0, 0, 4, 0]);
    s = commitDraft(s, changed, 4);
    expect(s.hands.map((h) => h.contract)).toEqual(["kupa", "kiz"]);
    expect(totals(s)).toEqual([-390, 0, -400, 0]);
  });
});

describe("Hesaplayıcı: tam oyun ve sıfır toplam", () => {
  it("rastgele 200 seçmeli parti: 20 elde biter, toplam 0, hesap doğrulanır", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rng = createRandom(seed);
      let s = session(CLASSIC_RULES, (seed % 4) as Seat);
      while (!isFinished(s)) s = randomHand(s, rng);
      expect(s.hands).toHaveLength(20);
      expect(zeroSumCheck(s)).toEqual({ total: 0, expected: 0, ok: true });
      expect(draftProblem(s, withCounts(pickContract(newDraft(s), "kupa"), [13, 0, 0, 0]))).toBe("finished");
      for (const seat of [0, 1, 2, 3] as const) expect(rightsOf(s, seat)).toEqual({ penaltiesLeft: 0, trumpsLeft: 0 });
    }
  });

  it("naturel düzen: kontratlar sabit sırayla gelir, yalnız koz rengi seçilir", () => {
    const rules: TableRules = { ...CLASSIC_RULES, selectionMode: "naturel" };
    const rng = createRandom(7);
    let s = session(rules);
    expect(contractChips(s, 0, 0)).toEqual([{ kind: "elAlmaz", used: 0, limit: 0, enabled: true, blocked: null }]);
    expect(newDraft(s).contract).toBe("elAlmaz");
    while (!isFinished(s)) s = randomHand(s, rng);
    expect(s.hands.map((h) => h.contract)).toEqual(rules.naturelOrder);
    expect(zeroSumCheck(s).total).toBe(0);
  });

  it("puanlar değişince kontrol yeni toplamlara göre yapılır", () => {
    const rules: TableRules = { ...CLASSIC_RULES, scores: { ...CLASSIC_RULES.scores, koz: 40 } };
    const rng = createRandom(3);
    let s = session(rules);
    while (!isFinished(s)) s = randomHand(s, rng);
    const check = zeroSumCheck(s);
    expect(check.expected).toBe(8 * 13 * 40 - 5200);
    expect(check.ok).toBe(true);
  });

  it("King yapma: koz elinde sınıra ulaşan oyuncu kazanır, parti biter", () => {
    const rules: TableRules = { ...CLASSIC_RULES, kingEndsGame: 10 };
    let s = session(rules);
    s = commitDraft(s, withCounts(pickContract(newDraft(s), "kupa"), [0, 13, 0, 0]), 2);
    expect(kingMade(s)).toBeNull();
    s = commitDraft(s, { ...withCounts(pickContract(newDraft(s), "koz"), [1, 10, 1, 1]), trump: "D" }, 3);
    expect(kingMade(s)).toEqual({ seat: 1, handIndex: 1 });
    expect(isFinished(s)).toBe(true);
    expect(winners(s)).toEqual([1]);
    expect(ranking(s)[0]).toMatchObject({ seat: 1, rank: 1 });
    expect(zeroSumCheck(s)).toEqual({ total: -390 + 650, expected: -390 + 650, ok: true });
  });

  it("sıralama: eşit puanlılar aynı sırayı paylaşır", () => {
    let s = session();
    s = commitDraft(s, withCounts(pickContract(newDraft(s), "kiz"), [0, 2, 0, 2]), 2);
    expect(ranking(s).map((r) => [r.seat, r.rank])).toEqual([
      [0, 1],
      [2, 1],
      [1, 3],
      [3, 3],
    ]);
    expect(winners(s)).toEqual([0, 2]);
  });
});

describe("Hesaplayıcı: silme, yedek", () => {
  it("seçmeli düzende her el silinir, naturelde yalnız son el", () => {
    let s = session();
    s = commitDraft(s, withCounts(pickContract(newDraft(s), "kupa"), [13, 0, 0, 0]), 2);
    s = commitDraft(s, withCounts(pickContract(newDraft(s), "kiz"), [4, 0, 0, 0]), 3);
    expect(deleteHand(s, 0, 4).hands.map((h) => h.contract)).toEqual(["kiz"]);
    let n = session({ ...CLASSIC_RULES, selectionMode: "naturel" });
    n = commitDraft(n, withCounts(newDraft(n), [13, 0, 0, 0]), 2);
    n = commitDraft(n, withCounts(newDraft(n), [13, 0, 0, 0]), 3);
    expect(canDeleteHand(n, 0)).toBe(false);
    expect(deleteHand(n, 0, 4)).toBe(n);
    expect(deleteHand(n, 1, 4).hands).toHaveLength(1);
  });

  it("dışa aktar → içe aktar aynı oturumları verir; bozuk oturum atlanır", () => {
    const rng = createRandom(11);
    let s = session();
    for (let i = 0; i < 6; i++) s = randomHand(s, rng);
    const file = exportSessions([s], 99);
    const back = parseExport(JSON.stringify(file));
    expect(back).toEqual({ sessions: [s], skipped: 0 });
    const broken = { ...file, sessions: [s, { ...s, id: "x", hands: [{ ...s.hands[0], counts: [1, 0, 0, 0] }] }] };
    expect(parseExport(JSON.stringify(broken))).toEqual({ sessions: [s], skipped: 1 });
    expect(parseExport("{")).toBeNull();
    expect(parseExport(JSON.stringify({ kind: "baska" }))).toBeNull();
  });

  it("birleştirme: aynı kimlikte yeni olan kalır", () => {
    const a = { ...session(), id: "a", updatedAt: 5 };
    const a2 = { ...a, name: "yeni", updatedAt: 9 };
    const b = { ...session(), id: "b", updatedAt: 7 };
    expect(mergeSessions([a, b], [a2]).map((s) => [s.id, s.name])).toEqual([
      ["a", "yeni"],
      ["b", "Cuma King gecesi"],
    ]);
  });
});

describe("Hesaplayıcı: öne çıkanlar", () => {
  it("en çok el (El Almaz + koz), Rıfkı'yı yiyen, en iyi koz eli", () => {
    let s = session();
    s = commitDraft(s, withCounts(pickContract(newDraft(s), "elAlmaz"), [5, 3, 3, 2]), 2);
    s = commitDraft(s, withCounts(pickContract(newDraft(s), "rifki"), [0, 1, 0, 0]), 3);
    s = commitDraft(s, withCounts(pickContract(newDraft(s), "rifki"), [0, 1, 0, 0]), 4);
    s = commitDraft(s, { ...withCounts(pickContract(newDraft(s), "koz"), [9, 2, 1, 1]), trump: "S" }, 5);
    const h = highlights(linesOf(s), s.rules);
    expect(h.mostTricks).toEqual({ seats: [0], value: 14 });
    expect(h.rifki).toEqual({ seats: [1], value: 2 });
    expect(h.bestTrump).toEqual({ seat: 0, score: 450, trump: "S" });
  });

  it("veri yoksa boş", () => {
    expect(highlights([], CLASSIC_RULES)).toEqual({ mostTricks: null, rifki: null, bestTrump: null });
  });
});
