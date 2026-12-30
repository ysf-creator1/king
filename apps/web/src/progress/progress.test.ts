import { describe, expect, it } from "vitest";
import { applyMatch, award, EMPTY_PROGRESS, loadProgress, qualifying, rankOf, saveProgress, type MatchRecord, type Progress } from "./progress";
import { createProgressStore } from "./store";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, v),
  };
}

const DAY = 864e5;
/** Öğlen (gece kuşu sayılmasın). */
const NOON = new Date(2026, 11, 1, 12).getTime();
const match = (over: Partial<MatchRecord> = {}): MatchRecord => ({ game: "okey", level: "hard", won: true, abandoned: false, endedAt: NOON, cast: [], beatBy: [], ...over });
const play = (p: Progress, ...ms: MatchRecord[]) => ms.reduce(applyMatch, p);

describe("kademe", () => {
  it("Çaylak → Gedikli (Orta/Zor 5) → Masa Kurdu (Zor 15) → Baş Köşe (Zor 40)", () => {
    expect(rankOf("okey", undefined)).toMatchObject({ rank: "caylak", next: { rank: "gedikli", have: 0, need: 5 } });
    expect(rankOf("okey", { w: [9, 4, 0], p: 13 }).rank).toBe("caylak");
    expect(rankOf("okey", { w: [0, 4, 1], p: 5 })).toMatchObject({ rank: "gedikli", next: { rank: "masaKurdu", have: 1, need: 15 } });
    expect(rankOf("okey", { w: [0, 0, 15], p: 15 }).rank).toBe("masaKurdu");
    expect(rankOf("okey", { w: [0, 0, 40], p: 40 })).toMatchObject({ rank: "basKose", next: null });
  });

  it("şans oyunlarında seviye yok: bütün galibiyetler sayılır", () => {
    expect(rankOf("papazKimde", { w: [5, 0, 0], p: 5 }).rank).toBe("gedikli");
    expect(rankOf("kizTavlasi", { w: [10, 3, 2], p: 15 }).rank).toBe("masaKurdu");
  });
});

describe("birikim ve rozetler", () => {
  it("ilk maç, seri, kibar oyuncu; yarıda bırakmak seriyi bozar", () => {
    let p = play(EMPTY_PROGRESS, match());
    expect(qualifying(p)).toContain("ilkCay");
    p = play(p, match(), match());
    expect(qualifying(p)).toContain("seri");
    p = play(p, match({ abandoned: true }));
    expect(p.winRun).toBe(0);
    expect(p.finishedRun).toBe(0);
    expect(p.games.okey).toEqual({ w: [0, 0, 3], p: 3 });
    p = play(p, ...Array.from({ length: 10 }, () => match({ won: false })));
    expect(qualifying(p)).toContain("kibar");
    expect(qualifying(p)).not.toContain("seri");
  });

  it("rozet bir kez kazanılınca kalır, seri bozulsa da", () => {
    let p = play(EMPTY_PROGRESS, match(), match(), match());
    const first = award(p, 1);
    expect(first.fresh).toEqual(expect.arrayContaining(["ilkCay", "seri"]));
    p = play(first.progress, match({ won: false }));
    const second = award(p, 2);
    expect(second.fresh).toEqual([]);
    expect(second.progress.badges.seri).toBe(1);
  });

  it("müdavim ayrı günleri sayar, gece kuşu gece yarısından sonra", () => {
    const p = play(EMPTY_PROGRESS, ...Array.from({ length: 7 }, (_, i) => match({ endedAt: NOON + i * DAY })), match({ endedAt: NOON + 6 * DAY + 3600e3 }));
    expect(p.days).toBe(7);
    expect(qualifying(p)).toContain("mudavim");
    expect(qualifying(p)).not.toContain("geceKusu");
    const night = play(p, match({ endedAt: new Date(2026, 11, 20, 2).getTime() }));
    expect(qualifying(night)).toContain("geceKusu");
  });

  it("rövanşçı: seni yenen karakteri sonraki maçta yen", () => {
    let p = play(EMPTY_PROGRESS, match({ won: false, cast: ["sabri", "gul"], beatBy: ["sabri"] }));
    expect(p.owe).toEqual(["sabri"]);
    expect(p.vs.sabri).toEqual([0, 1]);
    p = play(p, match({ cast: ["gul"] }));
    expect(qualifying(p)).not.toContain("rovansci");
    p = play(p, match({ cast: ["sabri", "hasmet"] }));
    expect(qualifying(p)).toContain("rovansci");
    expect(p.owe).toEqual([]);
    expect(p.vs.sabri).toEqual([1, 1]);
  });

  it("taşçı her taş oyununda galibiyet, ocakçı her oyunda biten maç ister", () => {
    let p = play(EMPTY_PROGRESS, match({ game: "okey" }), match({ game: "yuzBir" }));
    expect(qualifying(p)).not.toContain("tasci");
    p = play(p, match({ game: "perisan" }), match({ game: "domino" }), match({ game: "kastet" }));
    expect(qualifying(p)).toContain("tasci");
    expect(qualifying(p)).not.toContain("ocakci");
  });

  it("tahta ve kelime rozetleri: zarcı yalnız tavlaları, hamle ustası dama ve satrancı, söz ustası bütün kelime oyunlarını ister", () => {
    let p = play(EMPTY_PROGRESS, match({ game: "tavla" }), match({ game: "turnuvaTavla" }), match({ game: "dama" }), match({ game: "kelimeDizme" }));
    expect(qualifying(p)).toContain("zarci");
    expect(qualifying(p)).not.toContain("hamleci");
    expect(qualifying(p)).not.toContain("sozUstasi");
    p = play(p, match({ game: "satranc" }), match({ game: "kelimeYarisi" }), match({ game: "wordRace" }));
    expect(qualifying(p)).toEqual(expect.arrayContaining(["hamleci", "sozUstasi"]));
  });

  it("berabere biten maç galibiyet serisini bozmaz, karaktere kayıp yazmaz", () => {
    const p = play(EMPTY_PROGRESS, match({ game: "satranc" }), match({ game: "satranc", won: false, draw: true, cast: ["sabri"] }), match({ game: "satranc" }));
    expect(p.winRun).toBe(2);
    expect(p.vs.sabri).toBeUndefined();
  });

  it("usta eli ve zor lokma", () => {
    const p = play(EMPTY_PROGRESS, ...Array.from({ length: 15 }, () => match({ game: "batak" })));
    expect(qualifying(p)).toEqual(expect.arrayContaining(["usta", "zorLokma", "durdurulamaz"]));
    expect(qualifying(p)).not.toContain("pir");
  });

  it("kayıt gidip gelir; bozuk kayıt boş başlar", () => {
    const storage = memoryStorage();
    const p = award(play(EMPTY_PROGRESS, match({ cast: ["riza"] })), 5).progress;
    saveProgress(p, storage);
    expect(loadProgress(storage)).toEqual(p);
    storage.setItem("king.progress", "{bozuk");
    expect(loadProgress(storage)).toEqual(EMPTY_PROGRESS);
    storage.setItem("king.progress", JSON.stringify({ v: 1, games: { okey: { w: ["x", 2, -1], p: 3 } }, vs: { kimse: [1, 1] }, owe: ["sabri", "kimse"] }));
    const odd = loadProgress(storage);
    expect(odd.games.okey).toEqual({ w: [0, 2, 0], p: 3 });
    expect(odd.vs).toEqual({});
    expect(odd.owe).toEqual(["sabri"]);
  });
});

describe("ilerleme deposu", () => {
  const result = (endedAt: number, over: object = {}) => ({ game: "okey" as const, endedAt, level: "hard" as const, won: true, ...over });

  it("ilk açılışta eski sonuçlar sessizce işlenir; sonra yeni maç bildirim bırakır", () => {
    const store = createProgressStore({ storage: memoryStorage(), now: () => 99 });
    store.getState().sync("tables", [result(NOON), result(NOON + 1)]);
    expect(store.getState().notice).toBeNull();
    expect(store.getState().progress.badges.ilkCay).toBe(NOON + 1);
    store.getState().sync("king", []);
    store.getState().sync("tables", [result(NOON), result(NOON + 1), result(NOON + 2)]);
    expect(store.getState().notice).toMatchObject({ badges: ["seri"], rank: null });
    expect(store.getState().progress.badges.seri).toBe(99);
  });

  it("aynı sonuç iki kez sayılmaz; King ilk kez gelince de sessiz", () => {
    const store = createProgressStore({ storage: memoryStorage() });
    store.getState().sync("tables", []);
    store.getState().sync("tables", [result(NOON)]);
    store.getState().sync("tables", [result(NOON)]);
    expect(store.getState().progress.games.okey?.p).toBe(1);
    store.getState().dismiss();
    store.getState().sync("king", [result(NOON + 5, { game: "king" })]);
    expect(store.getState().notice).toBeNull();
    expect(store.getState().progress.games.king?.p).toBe(1);
  });

  it("kademe atlayınca bildirir", () => {
    const store = createProgressStore({ storage: memoryStorage() });
    store.getState().sync("tables", []);
    store.getState().sync("tables", Array.from({ length: 5 }, (_, i) => result(NOON + i)));
    expect(store.getState().notice?.rank).toEqual({ game: "okey", rank: "gedikli" });
  });

  it("sayaçlar: 25 tepki Sohbet ehli, 5 masa Masa sahibi", () => {
    const store = createProgressStore({ storage: memoryStorage() });
    for (let i = 0; i < 24; i++) store.getState().count("reacted");
    expect(store.getState().progress.badges.sohbetEhli).toBeUndefined();
    store.getState().count("reacted");
    expect(store.getState().notice?.badges).toEqual(["sohbetEhli"]);
    for (let i = 0; i < 5; i++) store.getState().count("hosted");
    expect(store.getState().progress.badges.masaSahibi).toBeDefined();
  });
});
