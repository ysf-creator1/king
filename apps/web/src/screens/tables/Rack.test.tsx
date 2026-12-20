import { kindFrom } from "@king/games";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Rack } from "./Rack";
import { tileName } from "./tiles";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("ıstaka: okey taşı", () => {
  const okey = kindFrom(1, 5);
  const okeyTile = okey; // ilk kopya: taş numarası = türü
  const other = kindFrom(0, 3);

  it("ters durur; dokununca 2 sn yüzü görünür, sonra yine ters döner; seçim de olur", () => {
    const onSelect = vi.fn();
    render(<Rack slots={[okeyTile, other, null]} cols={3} okey={okey} selected={[]} onSelect={onSelect} onMove={() => {}} onDrop={() => {}} />);
    const button = screen.getByRole("button", { name: tileName(okeyTile, okey) });
    const faceShown = () => button.querySelector("[data-color]") !== null;
    expect(faceShown()).toBe(false);
    expect(button.querySelector(`[data-fly="t:${okeyTile}"]`)).not.toBeNull();
    // İlk dokunuş yalnız yüzünü gösterir; açıkken ikinci dokunuş seçer.
    fireEvent.click(button);
    expect(onSelect).not.toHaveBeenCalled();
    expect(faceShown()).toBe(true);
    fireEvent.click(button);
    expect(onSelect).toHaveBeenCalledWith(okeyTile);
    act(() => vi.advanceTimersByTime(2100));
    expect(faceShown()).toBe(false);
    // Okey olmayan taş hep düz.
    expect(screen.getByRole("button", { name: tileName(other, okey) }).querySelector("[data-color]")).not.toBeNull();
  });
});
