import { describe, expect, it } from "vitest";
import { cardId, fullDeck, parseCardId } from "../src/index.js";

describe("deste", () => {
  it("52 farklı karttan oluşur", () => {
    const deck = fullDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck.map(cardId)).size).toBe(52);
  });

  it("kart kimliği gidiş-dönüş bozulmadan çevrilir", () => {
    for (const card of fullDeck()) {
      expect(parseCardId(cardId(card))).toEqual(card);
    }
  });

  it("geçersiz kimliği reddeder", () => {
    expect(() => parseCardId("X5")).toThrow();
    expect(() => parseCardId("S1")).toThrow();
  });
});
