import { CLASSIC_RULES, createGame, legalCardsFromView, viewFor, type CardId, type PlayerView, type TrickPlay } from "@king/engine";
import { describe, expect, it } from "vitest";
import { illegalReason } from "./illegal";

function view(partial: Partial<PlayerView> & { plays?: TrickPlay[] }): PlayerView {
  const base = viewFor(createGame(CLASSIC_RULES, { seed: 1, firstSelector: 0 }).state, 0);
  const plays = partial.plays ?? [];
  return {
    ...base,
    phase: "play",
    turn: 0,
    contract: "kupa",
    trump: null,
    ...partial,
    currentTrick: { leader: plays[0]?.seat ?? 0, plays },
  };
}

function reason(v: PlayerView, card: CardId) {
  const legal = legalCardsFromView(v);
  expect(legal).not.toContain(card);
  return illegalReason(v, card, legal);
}

describe("oynanamaz kart nedeni", () => {
  it("sıra sende değil", () => {
    expect(illegalReason(view({ turn: 1, hand: ["S2"] }), "S2", [])).toBe("notYourTurn");
  });

  it("renk izleme", () => {
    expect(reason(view({ hand: ["S2", "H5"], plays: [{ seat: 3, card: "S9" }] }), "H5")).toBe("followSuit");
  });

  it("kupa kırılmadan kupayla açılmaz", () => {
    expect(reason(view({ hand: ["S2", "H5"] }), "H5")).toBe("noHeartLead");
  });

  it("koz kırılmadan kozla açılmaz", () => {
    expect(reason(view({ contract: "koz", trump: "C", hand: ["S2", "C5"] }), "C5")).toBe("noTrumpLead");
  });

  it("rengi olmayan koz atmalı", () => {
    expect(reason(view({ contract: "koz", trump: "C", hand: ["D2", "C5"], plays: [{ seat: 3, card: "S9" }] }), "D2")).toBe("mustRuff");
  });

  it("kozla açılan elde büyük koz atmalı", () => {
    const v = view({ contract: "koz", trump: "C", trumpBroken: true, hand: ["C3", "C14"], plays: [{ seat: 3, card: "C9" }] });
    expect(reason(v, "C3")).toBe("mustOvertakeTrump");
  });

  it("rengi olmayan ceza kartını atmalı", () => {
    expect(reason(view({ hand: ["D2", "H5"], plays: [{ seat: 3, card: "S9" }] }), "D2")).toBe("mustDiscardPenalty");
  });

  it("yerdeki kart büyükse ceza kartını bırakmalı", () => {
    const v = view({ contract: "kiz", hand: ["S12", "S3"], plays: [{ seat: 3, card: "S14" }] });
    expect(reason(v, "S3")).toBe("mustDropPenalty");
  });

  it("yerdekini geçme zorunluluğu", () => {
    const v = view({ contract: "elAlmaz", rules: { ...CLASSIC_RULES, penaltyMustOvertake: true }, hand: ["S3", "S12"], plays: [{ seat: 3, card: "S9" }] });
    expect(reason(v, "S3")).toBe("mustOvertake");
  });
});
