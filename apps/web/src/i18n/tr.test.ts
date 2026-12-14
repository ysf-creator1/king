import { describe, expect, it } from "vitest";
import { tr } from "./tr";

function leaves(obj: unknown, path = ""): [string, unknown][] {
  if (typeof obj !== "object" || obj === null) return [[path, obj]];
  return Object.entries(obj).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
}

describe("Türkçe sözlük", () => {
  it("boş metin içermez", () => {
    for (const [path, value] of leaves(tr)) {
      expect(typeof value, path).toBe("string");
      expect((value as string).trim(), path).not.toBe("");
    }
  });
});
