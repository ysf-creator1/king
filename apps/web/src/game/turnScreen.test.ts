import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canTurn, turnBack, turnToLandscape, watchFullscreen } from "./turnScreen";

const lock = vi.fn();
const unlock = vi.fn();
let full: Element | null = null;
const size = (w: number, h: number) => {
  vi.stubGlobal("innerWidth", w);
  vi.stubGlobal("innerHeight", h);
};

beforeEach(() => {
  full = null;
  lock.mockReset().mockImplementation(async () => size(873, 393));
  unlock.mockReset();
  size(393, 873);
  vi.stubGlobal("screen", { width: 393, height: 873, orientation: { lock, unlock } });
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => full });
  document.documentElement.requestFullscreen = vi.fn(async () => void (full = document.documentElement));
  document.exitFullscreen = vi.fn(async () => {
    full = null;
    document.dispatchEvent(new Event("fullscreenchange"));
  });
});
afterEach(() => {
  turnBack();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("ekranı düğmeyle yan çevirme", () => {
  it("düğme yalnız kilidi olan dokunmatik telefonda çıkar", () => {
    expect(canTurn()).toBe(true);
    vi.stubGlobal("screen", { width: 834, height: 1194, orientation: { lock } });
    expect(canTurn()).toBe(false);
    vi.stubGlobal("screen", { width: 393, height: 873, orientation: {} });
    expect(canTurn()).toBe(false);
  });

  it("önce tam ekran, sonra yatay kilit; geri basınca ikisi de bırakılır", async () => {
    lock.mockImplementation(async () => {
      expect(full).not.toBeNull();
      size(873, 393);
    });
    expect(await turnToLandscape()).toBe(true);
    expect(lock).toHaveBeenCalledWith("landscape");
    turnBack();
    expect(unlock).toHaveBeenCalled();
    expect(full).toBeNull();
  });

  it("tarayıcı reddederse ya da telefon dönmezse tam ekranda kalmaz ve false döner", async () => {
    lock.mockRejectedValueOnce(new Error("NotSupportedError"));
    expect(await turnToLandscape()).toBe(false);
    expect(full).toBeNull();
    vi.useFakeTimers();
    lock.mockResolvedValueOnce(undefined);
    const result = turnToLandscape();
    await vi.advanceTimersByTimeAsync(2000);
    expect(await result).toBe(false);
    expect(full).toBeNull();
  });

  it("geri tuşuyla tam ekrandan çıkılınca kilit bizde sayılmaz", async () => {
    const off = watchFullscreen();
    await turnToLandscape();
    await document.exitFullscreen();
    unlock.mockClear();
    turnBack();
    expect(unlock).not.toHaveBeenCalled();
    off();
  });
});
