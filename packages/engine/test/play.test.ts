/** Yasal kartlar: KURALLAR §4–§6. Her ayar hem açık hem kapalı denenir. */
import { describe, expect, it } from "vitest";
import { legalPlays, trickWinner, type ContractKind } from "../src/index.js";
import { ctx, ids } from "./helpers.js";

const legal = (hand: string, c: ReturnType<typeof ctx>) => legalPlays(ids(hand), c);

describe("ortak kurallar", () => {
  it("el açan her kartı atabilir", () => {
    expect(legal("S2 H5 D9 C14", ctx("elAlmaz"))).toEqual(ids("S2 H5 D9 C14"));
  });

  it("renk izlemek zorunlu", () => {
    expect(legal("S2 S9 H5 D3", ctx("elAlmaz", { trick: ["S10"] }))).toEqual(ids("S2 S9"));
    expect(legal("S2 S9 H5 D3", ctx("koz", { trump: "D", trick: ["S10"] }))).toEqual(ids("S2 S9"));
  });

  it("boş elde yasal kart yok", () => {
    expect(legal("", ctx("elAlmaz"))).toEqual([]);
  });

  it("eli açılan rengin en büyüğü alır; başka renk almaz", () => {
    const t = ctx("elAlmaz", { trick: ["S10@0", "S14@1", "H14@2", "S3@3"] }).trick;
    expect(trickWinner(t, null)).toBe(1);
  });

  it("koz atıldıysa en büyük koz alır", () => {
    const t = ctx("koz", { trick: ["S10@0", "D2@1", "S14@2", "D5@3"] }).trick;
    expect(trickWinner(t, "D")).toBe(3);
    const kozLed = ctx("koz", { trick: ["D3@2", "D9@3", "S14@0", "D4@1"] }).trick;
    expect(trickWinner(kozLed, "D")).toBe(3);
    expect(trickWinner(t, "C")).toBe(2);
  });
});

describe("koz: trumpMustRuff", () => {
  const c = (on: boolean) => ctx("koz", { trump: "H", trick: ["S10"], rules: { trumpMustRuff: on } });
  it("açık: renk yoksa koz atmak zorunlu", () => {
    expect(legal("H3 H12 D4", c(true))).toEqual(ids("H3 H12"));
  });
  it("açık ama koz yoksa her kart", () => {
    expect(legal("D4 C9", c(true))).toEqual(ids("D4 C9"));
  });
  it("kapalı: renk yoksa her kart", () => {
    expect(legal("H3 H12 D4", c(false))).toEqual(ids("H3 H12 D4"));
  });
});

describe("koz: trumpMustOvertake ve overtakeScope", () => {
  it("kozla açılan elde büyük koz zorunlu (iki kapsamda da)", () => {
    for (const overtakeScope of ["trumpLed", "anyTrump"] as const) {
      const c = ctx("koz", { trump: "H", trick: ["H5", "H10"], trumpBroken: true, rules: { overtakeScope } });
      expect(legal("H3 H12 H14 S2", c)).toEqual(ids("H12 H14"));
    }
  });
  it("büyük koz yoksa küçük koz atılabilir", () => {
    const c = ctx("koz", { trump: "H", trick: ["H5", "H10"] });
    expect(legal("H3 H4 S2", c)).toEqual(ids("H3 H4"));
  });
  it("kapalı: kozla açılan elde her koz", () => {
    const c = ctx("koz", { trump: "H", trick: ["H5", "H10"], rules: { trumpMustOvertake: false } });
    expect(legal("H3 H12 H14 S2", c)).toEqual(ids("H3 H12 H14"));
  });
  it("trumpLed: başka renk açılınca koz kesen yükseltmek zorunda değil", () => {
    const c = ctx("koz", { trump: "H", trick: ["S5", "H10"], rules: { overtakeScope: "trumpLed" } });
    expect(legal("H3 H12 D4", c)).toEqual(ids("H3 H12"));
  });
  it("anyTrump: koz kesen de yükseltmek zorunda", () => {
    const c = ctx("koz", { trump: "H", trick: ["S5", "H10"], rules: { overtakeScope: "anyTrump" } });
    expect(legal("H3 H12 D4", c)).toEqual(ids("H12"));
  });
  it("anyTrump: büyütemiyorsa her koz", () => {
    const c = ctx("koz", { trump: "H", trick: ["S5", "H13"], rules: { overtakeScope: "anyTrump" } });
    expect(legal("H3 H12 D4", c)).toEqual(ids("H3 H12"));
  });
  it("anyTrump: renk izleyebilen renk izler", () => {
    const c = ctx("koz", { trump: "H", trick: ["S5", "H10"], rules: { overtakeScope: "anyTrump" } });
    expect(legal("S2 H14", c)).toEqual(ids("S2"));
  });
  it("anyTrump + koz zorunlu değil: başka renk ya da yükselten koz", () => {
    const c = ctx("koz", { trump: "H", trick: ["S5", "H10"], rules: { overtakeScope: "anyTrump", trumpMustRuff: false } });
    expect(legal("H3 H12 D4", c)).toEqual(ids("H12 D4"));
  });
  it("trumpLed + koz zorunlu değil: her kart", () => {
    const c = ctx("koz", { trump: "H", trick: ["S5", "H10"], rules: { trumpMustRuff: false } });
    expect(legal("H3 H12 D4", c)).toEqual(ids("H3 H12 D4"));
  });
  it("kapalı + anyTrump: koz kesen yükseltmek zorunda değil", () => {
    const c = ctx("koz", { trump: "H", trick: ["S5", "H10"], rules: { overtakeScope: "anyTrump", trumpMustOvertake: false } });
    expect(legal("H3 H12 D4", c)).toEqual(ids("H3 H12"));
  });
});

describe("koz: noTrumpLeadUntilBroken", () => {
  it("açık: koz kırılmadan kozla açılamaz", () => {
    expect(legal("H2 H9 S3", ctx("koz", { trump: "H" }))).toEqual(ids("S3"));
  });
  it("koz kırıldıysa kozla açılabilir", () => {
    expect(legal("H2 H9 S3", ctx("koz", { trump: "H", trumpBroken: true }))).toEqual(ids("H2 H9 S3"));
  });
  it("elde yalnız koz kaldıysa açılabilir", () => {
    expect(legal("H2 H9", ctx("koz", { trump: "H" }))).toEqual(ids("H2 H9"));
  });
  it("kapalı: kozla her zaman açılabilir", () => {
    expect(legal("H2 H9 S3", ctx("koz", { trump: "H", rules: { noTrumpLeadUntilBroken: false } }))).toEqual(ids("H2 H9 S3"));
  });
});

describe("ceza: noHeartLeadUntilBroken", () => {
  it.each(["kupa", "rifki"] as const)("açık: %s oyununda kupa kırılmadan kupa açılamaz", (k) => {
    expect(legal("H2 H13 S3", ctx(k))).toEqual(ids("S3"));
    expect(legal("H2 H13 S3", ctx(k, { heartsBroken: true }))).toEqual(ids("H2 H13 S3"));
    expect(legal("H2 H13", ctx(k))).toEqual(ids("H2 H13"));
  });
  it.each(["elAlmaz", "erkek", "kiz", "sonIki"] as const)("%s oyununda kupa yasağı yok", (k) => {
    expect(legal("H2 S3", ctx(k))).toEqual(ids("H2 S3"));
  });
  it("kapalı: kupa ile açılabilir", () => {
    expect(legal("H2 S3", ctx("kupa", { rules: { noHeartLeadUntilBroken: false } }))).toEqual(ids("H2 S3"));
  });
});

describe("ceza: mustDiscardPenaltyWhenVoid", () => {
  const cases: [ContractKind, string, string][] = [
    ["kupa", "H2 H9 D12 C13", "H2 H9"],
    ["kiz", "H2 D12 C12 C13", "D12 C12"],
    ["erkek", "H2 D11 C12 C13", "D11 C13"],
    ["rifki", "H2 H13 D12 C11", "H13"],
  ];
  it.each(cases)("açık: %s oyununda renk yoksa cezalı kart zorunlu", (kind, hand, expected) => {
    expect(legal(hand, ctx(kind, { trick: ["S10"] }))).toEqual(ids(expected));
  });
  it.each(cases)("kapalı: %s oyununda serbest", (kind, hand) => {
    expect(legal(hand, ctx(kind, { trick: ["S10"], rules: { mustDiscardPenaltyWhenVoid: false } }))).toEqual(ids(hand));
  });
  it.each(["elAlmaz", "sonIki"] as const)("%s oyununda zorunluluk yok", (kind) => {
    expect(legal("H2 H13 D12", ctx(kind, { trick: ["S10"] }))).toEqual(ids("H2 H13 D12"));
  });
  it("cezalı kart yoksa her kart", () => {
    expect(legal("D2 C9", ctx("kupa", { trick: ["S10"] }))).toEqual(ids("D2 C9"));
  });
  it("rifki: K♥ yoksa başka kupa zorunlu değil", () => {
    expect(legal("H2 H9 D4", ctx("rifki", { trick: ["S10"] }))).toEqual(ids("H2 H9 D4"));
  });
});

describe("ceza: mustDropPenaltyWhenBeaten", () => {
  it("kız: yerde büyük kart varsa kız inmek zorunda", () => {
    expect(legal("S12 S3", ctx("kiz", { trick: ["S14"] }))).toEqual(ids("S12"));
    expect(legal("S12 S3", ctx("kiz", { trick: ["S10"] }))).toEqual(ids("S12 S3"));
  });
  it("erkek: büyük kartın altında kalan K/J iner", () => {
    expect(legal("S13 S11 S3", ctx("erkek", { trick: ["S12"] }))).toEqual(ids("S11"));
    expect(legal("S13 S11 S3", ctx("erkek", { trick: ["S14"] }))).toEqual(ids("S13 S11"));
    expect(legal("S13 S11 S3", ctx("erkek", { trick: ["S9"] }))).toEqual(ids("S13 S11 S3"));
  });
  it("rifki: yerde A♥ varsa K♥ iner", () => {
    expect(legal("H13 H2", ctx("rifki", { trick: ["H14"], heartsBroken: true }))).toEqual(ids("H13"));
  });
  it("başka bir oyuncu sonradan büyük atmışsa da geçerli", () => {
    expect(legal("S12 S3", ctx("kiz", { trick: ["S2", "S14"] }))).toEqual(ids("S12"));
  });
  it.each(["kupa", "elAlmaz", "sonIki"] as const)("%s oyununda uygulanmaz", (kind) => {
    expect(legal("H13 H2", ctx(kind, { trick: ["H14"] }))).toEqual(ids("H13 H2"));
  });
  it("kapalı: ceza kartı tutulabilir", () => {
    const rules = { mustDropPenaltyWhenBeaten: false };
    expect(legal("S12 S3", ctx("kiz", { trick: ["S14"], rules }))).toEqual(ids("S12 S3"));
    expect(legal("H13 H2", ctx("rifki", { trick: ["H14"], rules }))).toEqual(ids("H13 H2"));
    expect(legal("S13 S11 S3", ctx("erkek", { trick: ["S12"], rules }))).toEqual(ids("S13 S11 S3"));
  });
});

describe("ceza: penaltyMustOvertake", () => {
  const on = { penaltyMustOvertake: true };
  it("açık: büyüğün varsa büyük atmak zorunlu", () => {
    expect(legal("S2 S12 S14 H3", ctx("elAlmaz", { trick: ["S10"], rules: on }))).toEqual(ids("S12 S14"));
  });
  it("açık: büyüğün yoksa her kart", () => {
    expect(legal("S2 S5 H3", ctx("elAlmaz", { trick: ["S10"], rules: on }))).toEqual(ids("S2 S5"));
  });
  it("kapalı (varsayılan): rengin her kartı", () => {
    expect(legal("S2 S12 S14 H3", ctx("elAlmaz", { trick: ["S10"] }))).toEqual(ids("S2 S12 S14"));
  });
  it("ceza kartı tutulamaz kuralı önce gelir", () => {
    expect(legal("S13 S11 S3", ctx("erkek", { trick: ["S12"], rules: on }))).toEqual(ids("S11"));
  });
  it("koz oyununda uygulanmaz", () => {
    expect(legal("S2 S12", ctx("koz", { trump: "H", trick: ["S10"], rules: on }))).toEqual(ids("S2 S12"));
  });
});
