import type { ModuleRoomInfo, RatingChange } from "@king/protocol";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { format, strings } from "../../i18n";
import { createLobbyStore } from "../../online/lobby";
import { ratingStore, receiveRatings } from "../../online/ratingStore";
import { createOnlineStore } from "../../online/store";
import { LobbyStoreProvider } from "../../online/useLobby";
import { OnlineStoreProvider } from "../../online/useOnline";
import { RematchPanel } from "../online/Rematch";
import { Plate } from "../tables/Plate";
import type { SeatsInfo } from "../tables/types";
import { RatingsSheet, signed } from "./Rating";

const t = strings.rating;

beforeEach(() => {
  localStorage.clear();
  ratingStore.setState({ ratings: { total: 0, title: 0, games: {} } });
});
afterEach(() => localStorage.clear());

const sheet = () => {
  const lobby = createLobbyStore({ url: null });
  render(
    <LobbyStoreProvider store={lobby}>
      <RatingsSheet onClose={() => {}} />
    </LobbyStoreProvider>,
  );
  return lobby;
};

describe("güç puanı sayfası", () => {
  it("maç yokken ne yapılacağını söyler", () => {
    sheet();
    expect(screen.getByText(t.empty)).toBeInTheDocument();
    expect(screen.getByTestId("rating-total")).toHaveTextContent(t.titles.cirak);
    expect(screen.getByText(t.carryOffline)).toBeInTheDocument();
  });

  it("toplamı ve oyunları (en yüksek üstte) gösterir; son hali cihazda kalır", () => {
    receiveRatings({ total: 431, title: 1, games: { tavla: { points: 1119, matches: 14, title: 1 }, king: { points: 1312, matches: 31, title: 2 } } });
    sheet();
    expect(screen.getByTestId("rating-total")).toHaveTextContent("431");
    expect(screen.getByTestId("rating-total")).toHaveTextContent(format(t.next, { title: "Usta", n: 169 }));
    const names = screen.getAllByText(/^(Tavla|King)$/).map((x) => x.textContent);
    expect(names).toEqual(["King", "Tavla"]);
    expect(JSON.parse(localStorage.getItem("king.ratings")!)).toMatchObject({ total: 431 });
  });

  it("taşıma: kod büyük yazılır, yanlış kod söylenir", () => {
    const lobby = sheet();
    act(() => lobby.setState({ status: "on" }));
    act(() => lobby.setState({ carry: { code: "12345678", expiresAt: Date.now() + 1000 } }));
    expect(screen.getByTestId("carry-code")).toHaveTextContent("1234 5678");
    const use = screen.getByRole("button", { name: t.carryUse });
    expect(use).toBeDisabled();
    fireEvent.change(screen.getByLabelText(t.carryLabel), { target: { value: "8765 4321" } });
    expect(use).toBeEnabled();
    expect(screen.getByText(t.carryWarn)).toBeInTheDocument();
    act(() => lobby.setState({ claim: "notFound" }));
    expect(screen.getByText(t.carryNotFound)).toBeInTheDocument();
  });
});

describe("plakada unvan rozeti", () => {
  const view = { me: 0, players: 2, turn: 0, scores: [0, 0] } as never;
  const seats: SeatsInfo = {
    names: ["Ayla", "Gül · YZ"],
    note: () => null,
    timer: null,
    rated: { game: "tavla", of: (seat) => (seat === 0 ? { points: 1260, matches: 3, title: 2, total: 260, totalTitle: 1 } : null) },
  };
  it("insanda rozet var, dokununca puanı açılır; bilgisayarda yok", () => {
    const { container } = render(
      <>
        <Plate view={view} seats={seats} seat={0} />
        <Plate view={view} seats={seats} seat={1} />
      </>,
    );
    expect(screen.getAllByRole("img", { name: "Usta" })).toHaveLength(1);
    expect(container.querySelector("[data-seat='1']")).not.toHaveAttribute("role");
    fireEvent.click(screen.getByRole("button", { name: /Ayla/ }));
    const card = within(screen.getByTestId("rating-card"));
    expect(card.getByText("1260")).toBeInTheDocument();
    expect(card.getByText(`Tavla · ${t.newcomer}`)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: strings.app.close }).at(-1)!);
    expect(screen.queryByTestId("rating-card")).toBeNull();
  });
});

describe("maç sonunda puan", () => {
  const show = (changes?: (RatingChange | null)[]) => {
    const human = (name: string) => ({ kind: "human", name, connected: true, away: false }) as const;
    const room: ModuleRoomInfo = { game: "tavla", code: "111111", phase: "over", host: 0, seats: [human("Ayla"), human("Barış")], rules: {}, botLevel: "easy", turnSeconds: 30, series: [1, 0], matches: 1, ...(changes ? { changes } : {}) };
    render(
      <OnlineStoreProvider store={createOnlineStore({ url: null })}>
        <RematchPanel room={room} mySeat={0} names={["Ayla", "Barış"]} winners={[0]} onLeave={() => {}} />
      </OnlineStoreProvider>,
    );
  };
  it("kendi değişimim ve rakibinki yazar; unvan atlayınca söyler", () => {
    show([
      { delta: 14, points: 1104, title: 1, was: 0 },
      { delta: -14, points: 980, title: 0, was: 0 },
    ]);
    const mine = screen.getByTestId("rating-result");
    expect(mine).toHaveTextContent(format(t.up, { title: "Kalfa" }));
    expect(mine).toHaveTextContent("1104");
    expect(mine).toHaveTextContent("+14");
    expect(screen.getByText("−14")).toBeInTheDocument();
  });
  it("sayılmayan maçta hiçbir şey yazmaz", () => {
    show();
    expect(screen.queryByTestId("rating-result")).toBeNull();
    expect([5, -3, 0].map(signed)).toEqual(["+5", "−3", "0"]);
  });
});
