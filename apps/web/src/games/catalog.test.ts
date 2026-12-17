import { describe, expect, it } from "vitest";
import { strings } from "../i18n";
import { GAMES, GAME_IDS, SECTION_IDS, gameInfo, gamesOf } from "./catalog";

describe("oyun kataloğu", () => {
  it("her oyun tam bir kez var ve adı sözlükte", () => {
    expect(GAMES.map((g) => g.id).sort()).toEqual([...GAME_IDS].sort());
    for (const id of GAME_IDS) {
      expect(strings.games[id].name).not.toBe("");
      expect(gameInfo(id).id).toBe(id);
    }
  });

  it("bölümlerde önce hazır oyunlar gelir, hiçbir oyun kaybolmaz", () => {
    const all = SECTION_IDS.flatMap((section) => {
      const { ready, soon } = gamesOf(section);
      expect(ready.every((g) => g.ready)).toBe(true);
      expect(soon.some((g) => g.ready)).toBe(false);
      return [...ready, ...soon];
    });
    expect(all).toHaveLength(GAMES.length);
  });
});
