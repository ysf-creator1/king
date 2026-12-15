import { CLASSIC_RULES, type PerSeat } from "@king/engine";
import { describe, expect, it } from "vitest";
import { shareThemes } from "../theme/tokens";
import type { ScoreLine } from "./model";
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  drawShareCard,
  fitText,
  formatDate,
  joinNames,
  shareCardModel,
  shareFileName,
  type DrawContext,
  type ShareCardInput,
} from "./shareCard";

const players: PerSeat<string> = ["Ali", "Burak", "Ceren", "Deniz"];
const line = (contract: ScoreLine["contract"], scores: PerSeat<number>, trump: ScoreLine["trump"] = null): ScoreLine => ({
  contract,
  trump,
  scores,
});

const date = new Date(2026, 11, 14, 21, 30).getTime();

function input(over: Partial<ShareCardInput> = {}): ShareCardInput {
  return {
    sessionName: "Cuma King gecesi",
    players,
    lines: [line("kiz", [-100, -200, 0, -100]), line("koz", [100, 50, 450, 50], "S"), line("rifki", [0, -320, 0, 0])],
    rules: CLASSIC_RULES,
    handLimit: 20,
    finished: true,
    kingSeat: null,
    date,
    source: "King · Hesap tut",
    ...over,
  };
}

describe("paylaşım görseli: model", () => {
  it("kazanan, sıralama, çubuklar ve öne çıkanlar", () => {
    const m = shareCardModel(input());
    expect(m.kicker).toBe("KING GECESİ · 3 EL");
    expect(m.title).toBe("Ceren kazandı");
    expect(m.subtitle).toBe("14 Aralık 2026 · Cuma King gecesi");
    expect(m.rows.map((r) => [r.rank, r.name, r.total])).toEqual([
      [1, "Ceren", 450],
      [2, "Ali", 0],
      [3, "Deniz", -50],
      [4, "Burak", -470],
    ]);
    expect(m.rows[3]!.fraction).toBe(1);
    expect(m.rows[1]!.fraction).toBe(0);
    expect(m.facts.map((f) => [f.label, f.name, f.suit, f.detail])).toEqual([
      ["En çok el alan", "Ceren", null, "9 el"],
      ["Rıfkı’yı yiyen", "Burak", null, "1 kez"],
      ["En iyi koz eli", "Ceren", "S", "+450"],
    ]);
    expect(m.footer).toBe("Toplam puan −70 · hesap doğrulandı");
    expect(m.verified).toBe(true);
  });

  it("oyun sürerken: önde olan ve el sayısı", () => {
    const m = shareCardModel(input({ finished: false }));
    expect(m.title).toBe("Ceren önde");
    expect(m.footer).toBe("El 3/20 · oyun sürüyor");
    expect(m.verified).toBe(false);
  });

  it("eşitlikte adlar birleşir; King yapan birinci olur", () => {
    const tie = shareCardModel(input({ lines: [line("kiz", [0, -200, 0, -200])] }));
    expect(tie.title).toBe("Ali ve Ceren kazandı");
    expect(tie.rows.map((r) => r.rank)).toEqual([1, 1, 3, 3]);
    const king = shareCardModel(input({ kingSeat: 3 }));
    expect(king.title).toBe("Deniz King yaptı");
    expect(king.rows[0]).toMatchObject({ name: "Deniz", rank: 1 });
  });

  it("veri yoksa öne çıkanlar boş", () => {
    const m = shareCardModel(input({ lines: [], finished: false }));
    expect(m.title).toBe("Cuma King gecesi");
    expect(m.facts.every((f) => f.name === "—")).toBe(true);
  });

  it("yardımcılar", () => {
    expect(joinNames(["A"])).toBe("A");
    expect(joinNames(["A", "B", "C"])).toBe("A, B ve C");
    expect(formatDate(new Date(2026, 0, 3).getTime())).toBe("3 Ocak 2026");
    expect(shareFileName("Cuma King gecesi", date)).toBe("king-cuma-king-gecesi-2026-12-14.png");
    expect(shareFileName("Şükrü'nün İç Çağrısı!", date)).toBe("king-sukru-nun-ic-cagrisi-2026-12-14.png");
    expect(shareFileName("???", date)).toBe("king-hesap-2026-12-14.png");
  });
});

/** Her karakteri 8 birim sayan sahte bağlam: yazılanları ve sınırları kaydeder. */
function fakeContext() {
  const texts: { text: string; x: number; y: number; align: string }[] = [];
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left",
    textBaseline: "alphabetic",
    lineCap: "butt",
    lineJoin: "miter",
    fillRect: () => {},
    fillText(text: string, x: number, y: number) {
      texts.push({ text, x, y, align: this.textAlign });
    },
    measureText: (text: string) => ({ width: [...text].length * 8 }),
    beginPath: () => {},
    roundRect: () => {},
    arc: () => {},
    fill: () => {},
    stroke: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    scale: () => {},
    moveTo: () => {},
    lineTo: () => {},
  };
  return { ctx: ctx as unknown as DrawContext, texts };
}

describe("paylaşım görseli: çizim", () => {
  it("metinleri kart içine yazar, uzun adları kısaltır", () => {
    const { ctx, texts } = fakeContext();
    const long: PerSeat<string> = ["Ali", "Abdurrahmangazi", "Ceren", "Deniz"];
    drawShareCard(ctx, shareCardModel(input({ players: long })), shareThemes.cream);
    const joined = texts.map((x) => x.text).join("|");
    expect(joined).toContain("Ceren kazandı");
    expect(joined).toContain("Toplam puan −70 · hesap doğrulandı");
    expect(joined).toContain("Abdurrahma…");
    for (const { text, x, y, align } of texts) {
      const w = [...text].length * 8;
      const left = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
      expect(left, text).toBeGreaterThanOrEqual(0);
      expect(left + w, text).toBeLessThanOrEqual(CARD_WIDTH);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(CARD_HEIGHT);
    }
  });

  it("fitText", () => {
    const { ctx } = fakeContext();
    expect(fitText(ctx, "Ali", 100)).toBe("Ali");
    expect(fitText(ctx, "Abdurrahman", 48)).toBe("Abdur…");
  });
});
