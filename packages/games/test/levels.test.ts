import { describe, expect, it, vi } from "vitest";
import { GAME_MODULES, LEVELS, PLAY_LEVELS, baseLevel, decideAt, levelsOf } from "../src/index";

describe("seviyeler", () => {
  it("Ekstra zor yalnız tavla ve turnuva tavlasında seçilir", () => {
    for (const module of Object.values(GAME_MODULES)) expect(levelsOf(module), module.id).toEqual(["tavla", "turnuvaTavla"].includes(module.id) ? PLAY_LEVELS : LEVELS);
  });

  it("Ekstra zoru olmayan oyunda o seviye Zor oynar; olanda kendi kararını verir", () => {
    const decide = vi.fn((_view: never, level: string) => level);
    expect(decideAt({ decide }, null as never, "expert", Math.random)).toBe("hard");
    expect(decideAt({ decide, expert: () => "tam güç" }, null as never, "expert", Math.random)).toBe("tam güç");
    expect(decideAt({ decide, expert: () => "tam güç" }, null as never, "hard", Math.random)).toBe("hard");
    expect(baseLevel("expert")).toBe("hard");
  });
});
