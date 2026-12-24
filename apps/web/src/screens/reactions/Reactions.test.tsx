import type { ReactionId } from "@king/protocol";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRef, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { strings } from "../../i18n";
import { botReaction, type Moment } from "../../reactions/bots";
import { Reactions, SEND_COOLDOWN_MS, SLOW_MS, type ReactionsProps } from "./Reactions";

const t = strings.reactions;

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.removeItem("king.reactions");
});
afterEach(() => vi.useRealTimers());

function Table({ children }: { children: (root: React.RefObject<HTMLElement | null>) => ReactNode }) {
  const root = useRef<HTMLElement>(null);
  return (
    <main ref={root}>
      {[0, 1, 2, 3].map((seat) => (
        <div key={seat} data-seat={seat}>
          {seat}
        </div>
      ))}
      {children(root)}
    </main>
  );
}

function setup(props: Partial<ReactionsProps> = {}) {
  const send = vi.fn<(r: ReactionId) => void>();
  const base = { game: "okey", me: 0, names: ["Sen", "Ayşe", "Mert", "Zeynep"], bots: [1, 2, 3], moment: null, stamp: "0-0", myTurn: false, teaseSlow: true, still: true, send } as const;
  const view = (extra: Partial<ReactionsProps>) => <Table>{(rootRef) => <Reactions rootRef={rootRef} {...base} {...props} {...extra} />}</Table>;
  const out = render(view({}));
  return { send, rerender: (extra: Partial<ReactionsProps>) => out.rerender(view(extra)) };
}

const bubbles = () => [...document.querySelectorAll<HTMLElement>("[data-testid=reaction-bubble]")];

/** Bot tepkisi çıkaran ilk anahtar (tohumlu, testte kesin). */
function keyWithReaction(make: (i: number) => Moment, bots: readonly number[]): Moment {
  for (let i = 0; ; i++) if (botReaction(make(i), bots)) return make(i);
}

describe("masada tepkiler", () => {
  it("tahtada ayrılmış yer varsa düğmeler onun içinde; gizli yuva atlanır", () => {
    const root = { current: null as HTMLElement | null };
    render(
      <main ref={(el) => void (root.current = el)}>
        <div data-seat={0}>0</div>
        <span data-reaction-slot="" data-testid="hidden" style={{ display: "none" }} />
        <span data-reaction-slot="" data-testid="slot" />
        <Reactions rootRef={root} game="okey" me={0} names={["Sen"]} bots={[]} moment={null} stamp="0-0" myTurn={false} teaseSlow={false} still />
      </main>,
    );
    act(() => vi.advanceTimersByTime(800));
    expect(screen.getByTestId("slot")).toContainElement(screen.getByTestId("reaction-buttons"));
    expect(screen.getByTestId("hidden")).toBeEmptyDOMElement();
  });

  it("🙂: son kullanılan yoksa Animasyonlar'da açılır; seçilen tepki plakamdan çıkar, gönderilir, 3 sn bekletir", () => {
    const { send } = setup({ bots: [] });
    fireEvent.click(screen.getByRole("button", { name: t.emojiButton }));
    expect(screen.queryByRole("tab", { name: t.tabRecent })).toBeNull();
    expect(screen.getByRole("tab", { name: t.tabGroups.of })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: t.tabGroups.takil }));
    fireEvent.click(screen.getByRole("button", { name: t.stickers["s-cay"] }));
    expect(send).toHaveBeenCalledWith("s-cay");
    expect(screen.queryByTestId("reaction-panel")).toBeNull();
    expect(bubbles().map((b) => b.dataset.reaction)).toEqual(["s-cay"]);
    expect(screen.getByRole("button", { name: t.emojiButton })).toBeDisabled();
    act(() => vi.advanceTimersByTime(SEND_COOLDOWN_MS));
    expect(screen.getByRole("button", { name: t.emojiButton })).toBeEnabled();
    // Balon sahnesi bitene kadar (3,6 sn) kalır.
    act(() => vi.advanceTimersByTime(700));
    expect(bubbles()).toHaveLength(0);
    // Yeniden açınca son kullanılanlar sekmesi var ve onda açılır.
    fireEvent.click(screen.getByRole("button", { name: t.emojiButton }));
    expect(screen.getByRole("tab", { name: t.tabRecent })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: t.tabEmojis }));
    fireEvent.click(screen.getByRole("button", { name: t.emojis["e-gul"] }));
    expect(send).toHaveBeenLastCalledWith("e-gul");
  });

  it("💬: hazır laflar; oyuna göre değişen laf", () => {
    const { send } = setup({ bots: [], game: "tavla" });
    fireEvent.click(screen.getByRole("button", { name: t.phraseButton }));
    fireEvent.click(screen.getByRole("button", { name: "Zarlar bugün benimle" }));
    expect(send).toHaveBeenCalledWith("p-bugun-benimle");
    expect(bubbles()[0]).toHaveTextContent("Zarlar bugün benimle");
  });

  it("gelen tepki gönderenin plakasından çıkar; 'gösterme' açıkken başkalarınınki görünmez", () => {
    const { rerender } = setup({ bots: [] });
    rerender({ incoming: { id: 1, seat: 2, r: "e-alkis" } });
    expect(bubbles().map((b) => b.dataset.reaction)).toEqual(["e-alkis"]);
    expect(bubbles()[0]).toHaveTextContent("Mert: Alkış");
    fireEvent.click(screen.getByRole("button", { name: t.emojiButton }));
    fireEvent.click(screen.getByRole("checkbox", { name: t.hideOthers }));
    expect(bubbles()).toHaveLength(0);
    rerender({ incoming: { id: 2, seat: 1, r: "e-gul" } });
    expect(bubbles()).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem("king.reactions")!)).toMatchObject({ hide: true });
  });

  it("masa açılırken var olan an tepki almaz", () => {
    const moment = keyWithReaction((i) => ({ key: `round-${i}`, kind: "round", seat: -1, winners: [1] }), [1, 2, 3]);
    // Masa açılırken var olan an (ör. el özetine dönüş): tepki yok.
    const opened = setup({ moment });
    act(() => vi.advanceTimersByTime(2000));
    expect(bubbles()).toHaveLength(0);
    opened.rerender({ moment: { ...moment } });
    act(() => vi.advanceTimersByTime(2000));
    expect(bubbles()).toHaveLength(0);
  });

  it("masada yeni an olunca bot gecikmeyle tepki verir", () => {
    const moment = keyWithReaction((i) => ({ key: `round-${i}`, kind: "round", seat: -1, winners: [1] }), [1, 2, 3]);
    const expected = botReaction(moment, [1, 2, 3])!;
    const { rerender } = setup();
    rerender({ moment });
    act(() => vi.advanceTimersByTime(expected.delay - 1));
    expect(bubbles()).toHaveLength(0);
    act(() => vi.advanceTimersByTime(1));
    expect(bubbles().map((b) => b.dataset.reaction)).toEqual([expected.r]);
  });

  it("sıra bende 20 sn'den uzun kalırsa bot takılabilir; yol gösterilen maçta takılmaz", () => {
    const moment = keyWithReaction((i) => ({ key: `slow-t${i}`, kind: "slow", seat: 0 }), [1, 2, 3]);
    const stamp = moment.key.slice("slow-".length);
    const expected = botReaction(moment, [1, 2, 3])!;
    const quiet = setup({ stamp, myTurn: true, teaseSlow: false });
    act(() => vi.advanceTimersByTime(SLOW_MS + 2000));
    expect(bubbles()).toHaveLength(0);
    quiet.rerender({ myTurn: true, teaseSlow: true });
    act(() => vi.advanceTimersByTime(SLOW_MS + expected.delay));
    expect(bubbles().map((b) => b.dataset.reaction)).toEqual([expected.r]);
  });
});
