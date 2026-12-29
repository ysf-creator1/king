import { CLASSIC_RULES, createGame, viewFor, type PlayerView } from "@king/engine";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it } from "vitest";
import { strings } from "../../i18n";
import { Scoreboard, ranked } from "../tables/Scoreboard";
import { HandsTable } from "./HandsTable";

const names = ["Sen", "Ayşe", "Mert", "Zeynep"];
const base = viewFor(createGame(CLASSIC_RULES, { seed: 1, firstSelector: 0 }).state, 0);
const view: PlayerView = {
  ...base,
  phase: "play",
  handIndex: 2,
  selector: 3,
  contract: "elAlmaz",
  history: [
    { handIndex: 0, selector: 1, contract: "rifki", trump: null, scores: [0, -320, 0, 0], tricksPlayed: 9 },
    { handIndex: 1, selector: 2, contract: "koz", trump: "H", scores: [150, 200, 250, 50], tricksPlayed: 13 },
  ],
  totals: [150, -120, 250, 50],
  handScores: [-50, 0, 0, 0],
};

describe("puan durumu: Eller sekmesi", () => {
  it("her elde ne oynandı, kim seçti, kim ne aldı; süren el ve toplam", () => {
    render(<HandsTable view={view} names={names} />);
    const rows = screen.getAllByRole("row");
    expect(rows).toHaveLength(5);
    expect(rows[1]).toHaveTextContent(/Rıfkı.*Ayşe seçti/);
    expect(within(rows[1]!).getAllByRole("cell").map((c) => c.textContent)).toEqual(["0", "−320", "0", "0"]);
    expect(rows[2]).toHaveTextContent("Mert seçti");
    expect(rows[3]).toHaveTextContent(strings.kingHands.playing);
    expect(within(rows[4]!).getAllByRole("cell")[0]).toHaveTextContent("100");
  });

  it("daha el oynanmadıysa bunu söyler", () => {
    render(<HandsTable view={{ ...base, phase: "select", contract: null }} names={names} />);
    expect(screen.getByText(strings.kingHands.empty)).toBeInTheDocument();
  });

  it("sekmeye dokunmak pencereyi kapatmaz, boşluğa dokunmak kapatır", () => {
    function Host() {
      const root = useRef<HTMLElement>(null);
      return (
        <main ref={root}>
          <Scoreboard rows={ranked([{ seats: [0], score: 150 }, { seats: [1], score: -120 }], 0)} me={0} names={names} rootRef={root} iconOnly detail={{ label: strings.kingHands.tab, content: <HandsTable view={view} names={names} /> }} />
        </main>
      );
    }
    render(<Host />);
    fireEvent.click(document.querySelector("[data-scoreboard]")!);
    fireEvent.click(screen.getByRole("tab", { name: strings.kingHands.tab }));
    expect(screen.getByRole("table")).toHaveTextContent("Rıfkı");
    fireEvent.click(screen.getByRole("dialog"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
