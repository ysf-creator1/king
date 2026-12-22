import { describe, expect, it } from "vitest";
// @ts-expect-error: düz JavaScript betiği (tip bildirimi yok)
import { gameVersions, render } from "../../../scripts/oyun-surumu.mjs";
import { readFileSync } from "node:fs";
import { GAME_KINDS } from "../src/lobby";
import { GAME_VERSIONS } from "../src/gameVersions";

describe("oyun sürümleri", () => {
  it("kural dosyalarıyla güncel (değilse: npm run surum)", () => {
    const file = readFileSync(new URL("../src/gameVersions.ts", import.meta.url), "utf8");
    expect(file).toBe(render(gameVersions()));
  });

  it("her çevrimiçi oyunun sürümü var", () => {
    for (const game of GAME_KINDS) expect(GAME_VERSIONS[game]).toMatch(/^[0-9a-f]{8}$/);
  });
});
