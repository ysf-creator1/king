import { BAR, OFF } from "@king/games";
import { describe, expect, it } from "vitest";
import { diceSpot, geometry, pointAt, spot, type Owner } from "./layout";

/** Telefon dik ve yan, küçük telefon, tablet, bilgisayar; yazı boyu normal ve en büyük. */
const BOARDS = [[378, 544], [308, 380], [600, 380], [598, 374], [748, 1000], [950, 686]].flatMap(([w, h]) => [1, 1.22].map((text) => ({ name: `${w}x${h} yazı ${text}`, g: geometry(w!, h!, text) })));

describe("tavla tahtasının ölçüleri", () => {
  it.each(BOARDS)("$name: bütün pullar tahtanın içinde, yığınlar karşı yığına değmez", ({ g }) => {
    for (const owner of [0, 1] as Owner[])
      for (let at = OFF; at <= BAR; at++)
        for (const n of [1, 5, 15])
          for (let i = 0; i < n; i++) {
            const p = spot(g, owner, at, i, n);
            expect(p.x - p.w / 2).toBeGreaterThanOrEqual(0);
            expect(p.x + p.w / 2).toBeLessThanOrEqual(g.w);
            expect(p.y - p.h / 2).toBeGreaterThanOrEqual(0);
            expect(p.y + p.h / 2).toBeLessThanOrEqual(g.h);
            if (at === OFF) continue;
            const upper = at === BAR ? owner === 1 : (owner === 0 ? at : 25 - at) > 12;
            const middle = g.top + g.field / 2;
            expect(upper ? p.y + p.h / 2 <= middle : p.y - p.h / 2 >= middle).toBe(true);
          }
  });

  it.each(BOARDS)("$name: pulun durduğu yere bırakınca o hane bulunur", ({ g }) => {
    for (let at = OFF; at <= BAR; at++)
      for (const i of [0, 4]) {
        const p = spot(g, 0, at, i, 5);
        expect(pointAt(g, p.x, p.y)).toBe(at);
      }
  });

  it.each(BOARDS)("$name: dört zar yarım tahtaya sığar", ({ g }) => {
    for (const owner of [0, 1] as Owner[])
      for (let i = 0; i < 4; i++) {
        const { x } = diceSpot(g, owner, i, 4);
        expect(x - g.die / 2).toBeGreaterThan(owner === 0 ? g.w * 0.4 : 0);
        expect(x + g.die / 2).toBeLessThan(owner === 0 ? g.w : g.w * 0.55);
      }
  });

  it("ölçülmemiş tahta hata vermez", () => {
    expect(spot(geometry(0, 0), 0, 6, 0, 5)).toMatchObject({ w: 0, h: 0 });
  });
});
