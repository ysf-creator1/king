import { describe, expect, it } from "vitest";
import { IllegalMove, defaultRules } from "../src/core";
import { tavlaGame, type TavlaState } from "../src/tavla/game";
import { BAR, OFF, TAVLA_FIELDS, allTurns, applyStep, distinctTurns, mayHitRun, nextSteps, pips, startSide, sumRoutes, type Side, type TavlaRules } from "../src/tavla/view";
import { playOut } from "./harness";

const RULES = defaultRules<TavlaRules>(TAVLA_FIELDS);
const empty = () => Array.from({ length: 26 }, () => 0);
/** `{ 6: 2, 25: 1 }` gibi: hane → pul sayısı. */
const side = (me: Record<number, number>, op: Record<number, number> = {}): Side => {
  const a = empty();
  const b = empty();
  for (const [k, v] of Object.entries(me)) a[Number(k)] = v;
  for (const [k, v] of Object.entries(op)) b[Number(k)] = v;
  return { me: a, op: b };
};
const total = (s: readonly number[]) => s.reduce((a, b) => a + b, 0);

/** Sıra 0'da, verilen zar ve konumla. */
function at(me: Record<number, number>, op: Record<number, number>, dice: number[], rules: Partial<TavlaRules> = {}): TavlaState {
  const state = tavlaGame.create({ ...RULES, ...rules }, 2, 1);
  const s = side(me, op);
  return { ...state, turn: 0, step: "move", dice, sides: [[...s.me], [...s.op]] };
}

describe("tavla hamleleri", () => {
  it("başlangıç 15 pul, 167 yol", () => {
    expect(total(startSide())).toBe(15);
    expect(pips(startSide())).toBe(167);
  });

  it("kapı (iki pul) kapalı, tek pul kırılır ve bara gider", () => {
    // Benim 7 hanem rakibin 18 hanesidir.
    expect(applyStep(side({ 13: 1 }, { 18: 2 }), { from: 13, die: 6 })).toBeNull();
    const hit = applyStep(side({ 13: 1 }, { 18: 1 }), { from: 13, die: 6 })!;
    expect(hit.me[7]).toBe(1);
    expect(hit.op[18]).toBe(0);
    expect(hit.op[BAR]).toBe(1);
  });

  it("kırık pul önce girer", () => {
    const s = side({ [BAR]: 1, 13: 2 }, {});
    expect(applyStep(s, { from: 13, die: 3 })).toBeNull();
    expect(applyStep(s, { from: BAR, die: 3 })!.me[22]).toBe(1);
    // Girilecek yer kapalıysa oynanamaz.
    expect(allTurns(side({ [BAR]: 1, 13: 2 }, { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 }), [3, 5])).toEqual([]);
  });

  it("toplama: hepsi evdeyken; büyük zarla en üstteki toplanır", () => {
    expect(applyStep(side({ 7: 1, 3: 1 }), { from: 3, die: 3 })).toBeNull();
    expect(applyStep(side({ 3: 2 }), { from: 3, die: 3 })!.me[OFF]).toBe(1);
    expect(applyStep(side({ 3: 1, 5: 1 }), { from: 3, die: 6 })).toBeNull();
    expect(applyStep(side({ 3: 1, 5: 1 }), { from: 5, die: 6 })!.me[OFF]).toBe(1);
  });

  it("zarların olabildiğince çoğu oynanır; tek zar oynanabiliyorsa büyüğü", () => {
    // 6-5: 24'teki pul 18'e gidemez (kapalı), 19'a gidip sonra 13'e: iki zar.
    const turns = allTurns(side({ 24: 1 }, { 7: 2 }), [6, 5]);
    expect(turns.map((t) => t.steps)).toEqual([[{ from: 24, die: 5 }, { from: 19, die: 6 }]]);
    // Yalnız birini oynayabilir: 6 da 1 de ayrı ayrı oynanır, sonrası kapalı → büyüğü (6).
    const one = allTurns(side({ 24: 1 }, { 8: 2 }), [6, 1]);
    expect(one.length).toBeGreaterThan(0);
    expect(one.every((t) => t.steps.length === 1 && t.steps[0]!.die === 6)).toBe(true);
  });

  it("çift gelince dört kez oynanır", () => {
    const turns = distinctTurns(side({ 24: 2, 13: 2 }), [3, 3]);
    expect(turns.every((t) => t.steps.length === 4)).toBe(true);
    expect(turns.some((t) => t.result.me[18] === 2)).toBe(true);
  });

  it("adım adım: yapılan adımdan sonra yalnız tutarlı adımlar önerilir", () => {
    const turns = allTurns(side({ 24: 1 }, { 7: 2 }), [6, 5]);
    expect(nextSteps(turns, [])).toEqual([{ from: 24, die: 5 }]);
    expect(nextSteps(turns, [{ from: 24, die: 5 }])).toEqual([{ from: 19, die: 6 }]);
  });

  it("toplam hedef: aynı pul iki zarla, ara hane açıksa; kapalı haneye uğrayan yol sayılmaz", () => {
    // Rakibin 6'sı = benim 19'um kapalı: 24'teki pul 5 ile oynayamaz, 6+5 ancak 18 üzerinden 13'e.
    const turns = allTurns(side({ 24: 1, 13: 2 }, { 6: 2 }), [6, 5]);
    expect(sumRoutes(turns, [], 24)).toEqual([{ to: 13, steps: [{ from: 24, die: 6 }, { from: 18, die: 5 }] }]);
    // Ara haneler (18 ve 19) kapalıysa toplam hedef yok.
    expect(sumRoutes(allTurns(side({ 24: 1, 13: 2 }, { 6: 2, 7: 2 }), [6, 5]), [], 24)).toEqual([]);
  });

  it("toplam hedef çiftte: 2×, 3×, 4× ayrı hedefler; bir adım oynandıktan sonra kalanlar", () => {
    const turns = allTurns(side({ 13: 1, 6: 2 }), [3, 3]);
    expect(sumRoutes(turns, [], 13).map((r) => [r.to, r.steps.length])).toEqual([
      [7, 2],
      [4, 3],
      [1, 4],
    ]);
    expect(sumRoutes(turns, [{ from: 13, die: 3 }], 10).map((r) => r.to)).toEqual([4, 1]);
  });

  it("toplam hedef toplamada biter: pul toplanınca yol devam etmez", () => {
    const turns = allTurns(side({ 6: 1, 1: 14, [OFF]: 0 }), [4, 2]);
    expect(sumRoutes(turns, [], 6)).toEqual([{ to: OFF, steps: [{ from: 6, die: 4 }, { from: 2, die: 2 }] }]);
  });
});

describe("vur-kaç", () => {
  // Rakibin 21'i = benim 4'üm: orada tek pulu var. 8'deki pulum 4 ile kırar; 3 ile 1. hanedeki pulumun üstüne kaçardı.
  const blot = side({ 8: 1, 13: 2, 1: 1 }, { 21: 1 });

  it("yasakken kendi evinde kıran pul kendi pulunun üstüne gidemez; serbestken gider", () => {
    const runs = (hitRun: boolean) => allTurns(blot, [4, 3], hitRun).filter((t) => t.steps[0]!.from === 8 && t.steps[1]?.from === 4);
    expect(runs(true)).toHaveLength(1);
    expect(runs(false)).toEqual([]);
    const hit = applyStep(blot, { from: 8, die: 4 }, false)!;
    expect(hit.stay).toEqual([4]);
    expect(applyStep(hit, { from: 4, die: 3 }, false)).toBeNull();
    // Öbür zar başka pulla oynanır.
    expect(applyStep(hit, { from: 13, die: 3 }, false)).not.toBeNull();
  });

  it("evin dışında kıran pul yoluna devam eder", () => {
    const outside = side({ 13: 1 }, { 16: 1 }); // benim 9'um
    const hit = applyStep(outside, { from: 13, die: 4 }, false)!;
    expect(hit.op[BAR]).toBe(1);
    expect(applyStep(hit, { from: 9, die: 3 }, false)).not.toBeNull();
  });

  it("açıkta tek kalacağı yere gitmek, bir pul daha kırmak ve toplanmak vur-kaç değildir", () => {
    const open = applyStep(side({ 8: 1, 13: 2 }, { 21: 1 }), { from: 8, die: 4 }, false)!;
    const moved = applyStep(open, { from: 4, die: 3 }, false)!;
    expect(moved.me[1]).toBe(1);
    const two = applyStep(side({ 8: 1, 13: 2 }, { 21: 1, 24: 1 }), { from: 8, die: 4 }, false)!;
    expect(applyStep(two, { from: 4, die: 3 }, false)!.op[BAR]).toBe(2);
    // Defterdeki konum: 6-6 ile 12'den 6'ya kırar, bütün pullar evde olunca kıran pul toplanır.
    const home = applyStep(side({ 12: 1, 2: 4, [OFF]: 10 }, { 19: 1 }), { from: 12, die: 6 }, false)!;
    expect(applyStep(home, { from: 6, die: 6 }, false)!.me[OFF]).toBe(11);
  });

  it("çiftte ilerleyen kıran pul hâlâ kıran puldur: sonra da kapıya kaçamaz", () => {
    const hit = applyStep(side({ 6: 1, 3: 1, 13: 2 }, { 20: 1 }), { from: 6, die: 1 }, false)!;
    const moved = applyStep(hit, { from: 5, die: 1 }, false)!;
    expect(moved.stay).toEqual([4]);
    expect(applyStep(moved, { from: 4, die: 1 }, false)).toBeNull();
  });

  it("üstüne ikinci pul gelirse biri gidebilir, öbürü kaçamaz", () => {
    const hit = applyStep(side({ 6: 3, 1: 1 }, { 22: 1 }), { from: 6, die: 3 }, false)!; // 3. hane
    const covered = applyStep(hit, { from: 6, die: 3 }, false)!;
    expect(covered.me[3]).toBe(2);
    const left = applyStep(covered, { from: 3, die: 2 }, false)!;
    expect(left.me[1]).toBe(2);
    expect(applyStep(left, { from: 3, die: 2 }, false)).toBeNull();
  });

  it("kalan zar yalnız kaçarak oynanabiliyorsa oynanmaz", () => {
    // 8'deki pul 4 ile kırar, 3 ile 1. hanedeki pulun üstüne kaçabilirdi.
    const one = side({ 8: 1, 1: 1 }, { 21: 1, 20: 2 }); // 5. hane kapalı: önce 3 oynanamaz
    expect(allTurns(one, [4, 3], false).map((t) => t.steps)).toEqual([[{ from: 8, die: 4 }]]);
    expect(allTurns(one, [4, 3], true).every((t) => t.steps.length === 2)).toBe(true);
  });

  it("motor ayara uyar; varsayılan yasak; turnuva tavlasında ve eski kayıtta serbest", () => {
    expect(RULES.hitRun).toBe(false);
    const steps = [{ from: 8, die: 4 }, { from: 4, die: 3 }];
    const me = { 8: 1, 1: 1, 13: 13 };
    expect(() => tavlaGame.apply(at(me, { 21: 1, 1: 14 }, [4, 3]), 0, { type: "play", steps })).toThrow(IllegalMove);
    expect(tavlaGame.apply(at(me, { 21: 1, 1: 14 }, [4, 3], { hitRun: true }), 0, { type: "play", steps }).sides[0]![1]).toBe(2);
    expect(mayHitRun({ matchTo: 5, crawford: true, backgammon: true })).toBe(true);
    expect(mayHitRun({ matchTo: 5, mars: true })).toBe(true);
  });
});

describe("tavla oyunu", () => {
  it("izinsiz sıra reddedilir; geçerli sıra uygulanır, sıra geçer", () => {
    const state = at({ 24: 1, 6: 14 }, { 24: 15 }, [6, 5]);
    expect(() => tavlaGame.apply(state, 0, { type: "play", steps: [{ from: 24, die: 6 }] })).toThrow(IllegalMove);
    expect(() => tavlaGame.apply(state, 0, { type: "roll" })).toThrow(IllegalMove);
    const next = tavlaGame.apply(state, 0, { type: "play", steps: [{ from: 24, die: 6 }, { from: 18, die: 5 }] });
    expect(next).toMatchObject({ turn: 1, step: "roll", dice: [] });
    expect(next.sides[0]![13]).toBe(1);
    const rolled = tavlaGame.apply(next, 1, { type: "roll" });
    expect(rolled.dice).toHaveLength(rolled.turn === 1 && rolled.step === "move" ? 2 : 0);
  });

  it("hiç pul toplamayan rakibe mars: 2 sayı; ayar kapalıyken 1", () => {
    const end = (rules: Partial<TavlaRules>, opOff: number) => {
      const state = at({ 1: 1, [OFF]: 14 }, { 24: 15 - opOff, [OFF]: opOff }, [3, 1], rules);
      return tavlaGame.apply(state, 0, { type: "play", steps: [{ from: 1, die: 3 }] });
    };
    expect(end({}, 0)).toMatchObject({ phase: "roundOver", scores: [2, 0], result: { winner: 0 } });
    expect(end({}, 1).scores).toEqual([1, 0]);
    expect(end({ mars: false }, 0).scores).toEqual([1, 0]);
    expect(end({ matchTo: 1 }, 1)).toMatchObject({ phase: "over", winners: [0] });
    const again = tavlaGame.next(end({}, 1));
    expect(again).toMatchObject({ phase: "play", round: 1, step: "roll", turn: 0 });
    expect(total(again.sides[0]!)).toBe(15);
  });

  it("kırık pul var ve altı kapı kapalıysa karşısı boşa atmaz: yer açılana kadar aynı oyuncu üst üste atar", () => {
    // Evim kapalı (6 kapı), rakibin pulu kırık; iki boş pulum 20 ve 18'de.
    const closed = { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 3, 20: 1, 18: 1 };
    let state = tavlaGame.apply(at(closed, { [BAR]: 1, 1: 14 }, [2, 1]), 0, { type: "play", steps: [{ from: 20, die: 2 }, { from: 18, die: 1 }] });
    expect(state).toMatchObject({ turn: 0, step: "roll", dice: [] });
    expect(state.events.at(-1)).toMatchObject({ type: "closed", seat: 1 });
    expect(() => tavlaGame.apply(state, 1, { type: "roll" })).toThrow(IllegalMove);
    // İkinci kez geçerken yeniden duyurulmaz.
    state = tavlaGame.apply({ ...state, step: "move", dice: [2, 1] }, 0, { type: "play", steps: [{ from: 18, die: 2 }, { from: 17, die: 1 }] });
    expect(state.turn).toBe(0);
    expect(state.events.filter((e) => e.type === "closed")).toHaveLength(1);
    // Bir kapı açılınca sıra karşıya geçer.
    const open = tavlaGame.apply(at({ 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2, 0: 3 }, { [BAR]: 1, 1: 14 }, [6, 5]), 0, { type: "play", steps: [{ from: 6, die: 6 }, { from: 5, die: 5 }] });
    expect(open).toMatchObject({ turn: 1, step: "roll" });
  });

  it("oynayamayan oyuncunun karşısı da kapalıysa sıra yine oynayamayana döner", () => {
    let state = at({ 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2, 24: 3 }, { [BAR]: 1, 7: 2, 13: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 }, []);
    // 24'ten çıkış kapalı: 1-6 arası her zar rakip kapısına gelir; evdekiler 6-6 ile oynanamaz.
    state = { ...state, step: "roll", dice: [] };
    let stuck = false;
    for (let rng = 1; rng < 400 && !stuck; rng++) {
      const after = tavlaGame.apply({ ...state, rng }, 0, { type: "roll" });
      if (after.events.at(-2)?.type !== "noMove") continue;
      stuck = true;
      expect(after).toMatchObject({ turn: 0, step: "roll" });
      expect(after.events.at(-1)).toMatchObject({ type: "closed", seat: 1 });
    }
    expect(stuck).toBe(true);
  });

  it("oynanacak yer yoksa sıra kendiliğinden geçer", () => {
    let state = at({ [BAR]: 1, 13: 14 }, { 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2, 24: 3 }, []);
    state = { ...state, step: "roll", dice: [] };
    const after = tavlaGame.apply(state, 0, { type: "roll" });
    expect(after).toMatchObject({ turn: 1, step: "roll" });
    expect(after.events.at(-1)!.type).toBe("noMoveBar");
  });

  it.each([{}, { mars: false }, { matchTo: 3 }])("botlarla maç biter, pullar korunur: %j", { timeout: 30_000 }, (over) => {
    for (let seed = 1; seed <= 4; seed++) {
      playOut(tavlaGame, {
        rules: { ...RULES, matchTo: 1, ...over },
        players: 2,
        seed,
        levels: ["hard", "easy"],
        check: (s: TavlaState) => {
          for (const seat of [0, 1]) expect(total(s.sides[seat]!)).toBe(15);
        },
      });
    }
  });

  it("ağdan gelen hamle okunur ya da reddedilir", () => {
    expect(tavlaGame.parseMove({ type: "play", steps: [{ from: 25, die: 3 }] })).toEqual({ type: "play", steps: [{ from: 25, die: 3 }] });
    for (const bad of [{ type: "play", steps: [{ from: 0, die: 3 }] }, { type: "play", steps: [{ from: 3, die: 7 }] }, { type: "play", steps: new Array(5).fill({ from: 3, die: 1 }) }, { type: "x" }]) expect(tavlaGame.parseMove(bad)).toBeNull();
  });

  it("görüşte rastgelelik durumu yok", () => {
    const state = tavlaGame.create(RULES, 2, 4);
    expect(JSON.stringify(tavlaGame.viewFor(state, 0))).not.toContain(String(state.rng));
  });
});
