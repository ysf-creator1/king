import { describe, expect, it } from "vitest";
import { defaultRules, normalizeRules, parseRules, type RuleField } from "../src/core";

interface Sample {
  readonly rounds: number;
  readonly open: boolean;
}

const FIELDS: readonly RuleField<Sample>[] = [
  { key: "rounds", kind: "number", min: 1, max: 99, fallback: 11, presets: [5, 7, 11] },
  { key: "open", kind: "toggle", fallback: true },
];

describe("serbest sayı ayarı", () => {
  it("varsayılanı verir", () => {
    expect(defaultRules(FIELDS)).toEqual({ rounds: 11, open: true });
  });

  it("aralıktaki tam sayıyı kabul eder, ön ayarda olmasa da", () => {
    expect(normalizeRules(FIELDS, { rounds: 23, open: false })).toEqual({ rounds: 23, open: false });
    expect(normalizeRules(FIELDS, { rounds: 1 }).rounds).toBe(1);
    expect(normalizeRules(FIELDS, { rounds: 99 }).rounds).toBe(99);
  });

  it("aralık dışını, kesirliyi ve sayı olmayanı varsayılana çevirir", () => {
    for (const rounds of [0, 100, -3, 2.5, "7", null, Number.NaN]) expect(normalizeRules(FIELDS, { rounds }).rounds).toBe(11);
  });

  it("ağdan gelen geçersiz sayıyı reddeder", () => {
    expect(parseRules(FIELDS, { rounds: 13, open: true })).toEqual({ rounds: 13, open: true });
    expect(parseRules(FIELDS, { rounds: 0, open: true })).toBeNull();
    expect(parseRules(FIELDS, { rounds: "13", open: true })).toBeNull();
  });
});
