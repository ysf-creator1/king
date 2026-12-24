import { REACTION_IDS } from "@king/protocol";
import { describe, expect, it } from "vitest";
import { GAME_IDS } from "../games/catalog";
import { botReaction, CHANCE, MAX_DELAY, MIN_DELAY, toneOf, type Moment, type MomentKind } from "./bots";
import { REACTIONS, reactionDef, reactionText } from "./catalog";
import { loadPrefs, pushRecent, RECENT_MAX, savePrefs } from "./recent";

const many = (kind: MomentKind, extra: Partial<Moment> = {}, bots = [1, 2, 3], n = 2000) =>
  Array.from({ length: n }, (_, i) => botReaction({ key: `${kind}-${i}`, kind, seat: 0, ...extra }, bots));

describe("tepki kataloğu", () => {
  it("her kimliğin türü, tonu ve yazısı var; emojilerin karakteri var", () => {
    expect(REACTIONS).toHaveLength(REACTION_IDS.length);
    for (const r of REACTIONS) {
      for (const game of GAME_IDS) expect(reactionText(r.id, game).length).toBeGreaterThan(0);
      if (r.kind === "emoji") expect(r.emoji).toBeTruthy();
    }
    expect(reactionText("p-bugun-benimle", "tavla")).toBe("Zarlar bugün benimle");
    expect(reactionText("p-bugun-benimle", "okey")).toBe("Taşlar bugün benimle");
    expect(reactionText("p-bugun-benimle", "king")).toBe("Kartlar bugün benimle");
  });
});

describe("bot tepkileri", () => {
  it("aynı an her zaman aynı tepkiyi verir (çevrimiçinde her istemci aynısını görür)", () => {
    const m: Moment = { key: "round-3", kind: "round", seat: 0, winners: [2] };
    expect(botReaction(m, [1, 2, 3])).toEqual(botReaction(m, [1, 2, 3]));
  });

  it("sıklık düşük ve olasılığa yakın; gecikme sınırlar içinde", () => {
    for (const kind of ["big", "round", "over", "slow"] as const) {
      const out = many(kind, { winners: [1] });
      const rate = out.filter(Boolean).length / out.length;
      expect(rate).toBeGreaterThan(CHANCE[kind] - 0.05);
      expect(rate).toBeLessThan(CHANCE[kind] + 0.05);
      for (const r of out) {
        if (!r) continue;
        expect(r.delay).toBeGreaterThanOrEqual(MIN_DELAY);
        expect(r.delay).toBeLessThanOrEqual(MAX_DELAY);
      }
    }
  });

  it("bot yoksa tepki yok; yavaş kalan ya da tepki gönderen kendine cevap vermez", () => {
    expect(many("round", { winners: [0] }, []).every((r) => r === null)).toBe(true);
    expect(many("slow", { seat: 1 }, [1]).every((r) => r === null)).toBe(true);
    expect(many("reply", { seat: 2, r: "e-gul" }, [1, 2, 3]).every((r) => r === null || r.seat !== 2)).toBe(true);
  });

  it("kazanan bot gaz verir, kaybeden iğneleyici bot kazananı kutlamaz", () => {
    const won = many("over", { winners: [1] }, [1]).filter((r) => r !== null);
    expect(toneOf(1)).toBe("hype");
    expect(won.every((r) => ["s-kupa", "e-parti", "p-form"].includes(r!.r))).toBe(true);
    const lost = many("over", { winners: [0] }, [2]).filter((r) => r !== null);
    expect(toneOf(2)).toBe("tease");
    expect(lost.every((r) => reactionDef(r!.r).tone !== "sweet" || r!.r === "p-sans")).toBe(true);
  });

  it("yavaş oyuncuya tatlı bot çay ikram eder, iğneleyici bot uyarır", () => {
    const sweet = many("slow", { seat: 0 }, [3]).filter((r) => r !== null);
    expect(toneOf(3)).toBe("sweet");
    expect(sweet.every((r) => ["s-cay", "e-cay", "e-dusun"].includes(r!.r))).toBe(true);
    const tease = many("slow", { seat: 0 }, [2]).filter((r) => r !== null);
    expect(tease.some((r) => r!.r === "p-uyuma")).toBe(true);
  });
});

describe("tepki tercihleri", () => {
  it("son kullanılanlar en yeni başta, yinelenmez, en çok 8", () => {
    let recent = pushRecent([], "e-gul");
    recent = pushRecent(recent, "s-cay");
    recent = pushRecent(recent, "e-gul");
    expect(recent).toEqual(["e-gul", "s-cay"]);
    for (const id of REACTION_IDS.slice(0, 12)) recent = pushRecent(recent, id);
    expect(recent).toHaveLength(RECENT_MAX);
  });

  it("kayıt okunur; bozuk ya da bilinmeyen kimlik atılır", () => {
    savePrefs({ recent: ["e-gul"], hide: true });
    expect(loadPrefs()).toEqual({ recent: ["e-gul"], hide: true });
    localStorage.setItem("king.reactions", JSON.stringify({ recent: ["x-yok", "s-cay"], hide: "evet" }));
    expect(loadPrefs()).toEqual({ recent: ["s-cay"], hide: false });
    localStorage.setItem("king.reactions", "{bozuk");
    expect(loadPrefs()).toEqual({ recent: [], hide: false });
  });
});

describe("karakterli bot tepkileri", () => {
  const moments = Array.from({ length: 400 }, (_, i) => ({ key: `k${i}`, kind: "round" as const, seat: 0, winners: [0] }));

  it("ton karakterden gelir; laf ebesi sessizden çok daha sık konuşur", () => {
    const persona = (seat: number) => (seat === 1 ? { tone: "tease" as const, chatty: 1.6 } : { tone: "sweet" as const, chatty: 0.4 });
    const out = moments.map((m) => botReaction(m, [1, 2], persona)).filter((r) => r !== null);
    const loud = out.filter((r) => r.seat === 1).length;
    const quiet = out.filter((r) => r.seat === 2).length;
    expect(loud).toBeGreaterThan(quiet * 2.5);
    const teasePool = ["p-acemi", "p-sans", "s-tukur", "p-hesapta-yok"];
    expect(out.filter((r) => r.seat === 1).every((r) => teasePool.includes(r.r))).toBe(true);
  });

  it("hep sessiz masada tepki seyrekleşir", () => {
    const quiet = () => ({ tone: "sweet" as const, chatty: 0.4 });
    const base = moments.filter((m) => botReaction(m, [1, 2, 3]) !== null).length;
    const calm = moments.filter((m) => botReaction(m, [1, 2, 3], quiet) !== null).length;
    expect(calm).toBeLessThan(base * 0.6);
  });
});
