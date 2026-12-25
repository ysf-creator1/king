import type { BaseView } from "@king/games";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it } from "vitest";
import { moduleOf } from "../../tables/store";
import { hasTypeField, playSummary } from "./GameSettings";
import { Scoreboard, hasScoreboard, ranked, standingsOf } from "./Scoreboard";

const view = (scores: number[], rules: object = {}, me = 0): BaseView => ({ me, players: scores.length, scores, rules }) as unknown as BaseView;
const rules = (game: "batak" | "yuzBir" | "perisan", over: object) => ({ ...Object.fromEntries(moduleOf(game).fields.map((f) => [f.key, f.fallback])), ...over }) as never;

describe("skor tablosu", () => {
  it("puana göre sıralar; eşit puan aynı sırayı paylaşır, eşitlikte ben önce", () => {
    const rows = standingsOf("batak", view([5, 9, 5, -2], rules("batak", {}), 2), false);
    expect(rows.map((r) => [r.seats[0], r.place])).toEqual([[1, 1], [2, 2], [0, 2], [3, 4]]);
  });

  it("az puanın iyi olduğu oyunda en az olan birinci", () => {
    expect(standingsOf("pisYedili", view([30, 7, 12]), true).map((r) => r.seats[0])).toEqual([1, 2, 0]);
  });

  it("eşli oyunda takımlar sıralanır: puanı ayrı yazılanlar toplanır, ortak olanlar toplanmaz", () => {
    expect(standingsOf("yuzBir", view([10, 40, 20, 50], rules("yuzBir", { partners: true })), true)).toEqual([
      { seats: [0, 2], score: 30, place: 1 },
      { seats: [1, 3], score: 90, place: 2 },
    ]);
    expect(standingsOf("batak", view([8, 3, 8, 3], rules("batak", { mode: "partners" })), false)[0]).toEqual({ seats: [0, 2], score: 8, place: 1 });
  });

  it("tek oyunluk maçta ve Kelime Yarışı'nda yoktur", () => {
    expect(hasScoreboard("satranc", view([0, 0], { games: 1 }))).toBe(false);
    expect(hasScoreboard("satranc", view([0, 0], { games: 3 }))).toBe(true);
    expect(hasScoreboard("tavla", view([0, 0], { matchTo: 5 }))).toBe(true);
    expect(hasScoreboard("kelimeYarisi", view([0, 0]))).toBe(false);
  });

  for (const iconOnly of [false, true])
    it(`${iconOnly ? "kürsü" : "tablo"}: dokununca puan durumu açılır, Escape ile kapanır`, async () => {
      function Host() {
        const root = useRef<HTMLElement>(null);
        const rows = ranked([{ seats: [0], score: 4 }, { seats: [1], score: 9 }], 0);
        return (
          <main ref={root}>
            <Scoreboard rows={rows} me={0} names={["Sen", "Ayşe"]} rootRef={root} iconOnly={iconOnly} />
          </main>
        );
      }
      render(<Host />);
      const button = document.querySelector<HTMLButtonElement>(`[data-scoreboard="${iconOnly ? "icon" : "table"}"]`)!;
      // Açık tablo ilk ölçüme dek görünmez.
      await waitFor(() => expect(button).toBeVisible());
      expect(button).toHaveAccessibleName("Puan durumu: Ayşe 9, Sen 4");
      fireEvent.click(button);
      expect(screen.getByRole("dialog")).toHaveTextContent("5 geride");
      fireEvent.keyDown(window, { key: "Escape" });
      expect(screen.queryByRole("dialog")).toBeNull();
    });
});

describe("oyunun türü Oyna'nın üstünde", () => {
  it("özet seçimi söyler", () => {
    expect(playSummary("batak", { rules: rules("batak", { mode: "partners" }), level: "hard" })).toBe("Eşli · 10 el · Zor");
    expect(playSummary("yuzBir", { rules: rules("yuzBir", {}), level: "easy" })).toBe("Tekli · 5 el · Kolay");
    expect(playSummary("pisti", { rules: rules("batak", {}), level: "easy" })).toBeNull();
    expect(["batak", "yuzBir", "perisan", "okey"].map((g) => hasTypeField(g as never))).toEqual([true, true, true, false]);
  });
});
