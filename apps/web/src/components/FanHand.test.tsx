import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PlayStyle } from "../game/settings";
import { cardName } from "../i18n";
import { FanHand } from "./FanHand";

function setup(playStyle: PlayStyle) {
  const onPlay = vi.fn();
  render(<FanHand cards={["S14", "H2"]} legal={["S14", "H2"]} active playStyle={playStyle} onPlay={onPlay} onIllegal={() => undefined} />);
  const card = () => screen.getByRole("button", { name: new RegExp(`^${cardName("S14")}`) });
  return { onPlay, card };
}

// fireEvent.click: detail 1 = dokunuş/fare; detail 0 = klavye.
const tap = (el: HTMLElement) => fireEvent.click(el, { detail: 1 });

describe("Oynama biçimi", () => {
  it("dokun-seç: ilk dokunuş seçer, ikincisi oynar", () => {
    const { onPlay, card } = setup("tap");
    tap(card());
    expect(onPlay).not.toHaveBeenCalled();
    tap(card());
    expect(onPlay).toHaveBeenCalledWith("S14");
  });

  it("tek dokunuş: ilk dokunuş oynar", () => {
    const { onPlay, card } = setup("oneTap");
    tap(card());
    expect(onPlay).toHaveBeenCalledWith("S14");
  });

  it("yalnız sürükle: dokunuş oynamaz, klavyeyle yine oynanır", () => {
    const { onPlay, card } = setup("drag");
    tap(card());
    tap(card());
    expect(onPlay).not.toHaveBeenCalled();
    fireEvent.click(card(), { detail: 0 });
    expect(onPlay).toHaveBeenCalledWith("S14");
  });
});
