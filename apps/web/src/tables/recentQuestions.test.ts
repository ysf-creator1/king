import { beforeEach, describe, expect, it } from "vitest";
import { RECENT_MS, recentQuestions, rememberQuestion } from "./recentQuestions";

describe("yakında sorulan sorular", () => {
  beforeEach(() => localStorage.clear());

  it("eskiden yeniye saklar, yeniden sorulan sona geçer, 24 saat sonra düşer", () => {
    rememberQuestion("aklm", localStorage, 1000);
    rememberQuestion("aams", localStorage, 2000);
    rememberQuestion("aklm", localStorage, 3000);
    expect(recentQuestions(localStorage, 4000)).toEqual(["aams", "aklm"]);
    expect(recentQuestions(localStorage, 2000 + RECENT_MS)).toEqual(["aklm"]);
    expect(recentQuestions(localStorage, 3000 + RECENT_MS)).toEqual([]);
  });

  it("bozuk kayıtta boş liste", () => {
    localStorage.setItem("king.games.recentQuestions", "{bozuk");
    expect(recentQuestions()).toEqual([]);
  });
});
