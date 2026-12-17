import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SETTLE_MS, UPDATE_CHECK_MS, attachUpdates } from "./update";

function setup({ controlled = true, idle = true } = {}) {
  const container = Object.assign(new EventTarget(), { controller: controlled ? ({} as ServiceWorker) : null });
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const state = { idle, now: 0 };
  const listeners = new Set<() => void>();
  const reload = vi.fn();
  const update = vi.fn(async () => undefined);
  const detach = attachUpdates(
    {
      container: container as unknown as ServiceWorkerContainer,
      register: async () => ({ update }) as unknown as ServiceWorkerRegistration,
      isIdle: () => state.idle,
      subscribe: (l) => {
        listeners.add(l);
        return () => listeners.delete(l);
      },
      reload,
      now: () => state.now,
    },
    doc as unknown as Document,
  );
  return {
    state,
    reload,
    update,
    detach,
    newVersion: () => container.dispatchEvent(new Event("controllerchange")),
    changed: () => listeners.forEach((l) => l()),
    visible: () => doc.dispatchEvent(new Event("visibilitychange")),
  };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("yeni sürüm", () => {
  it("ana ekranda boş durunca, yalnız bir kez yüklenir", () => {
    const s = setup();
    s.newVersion();
    s.changed();
    expect(s.reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SETTLE_MS * 3);
    expect(s.reload).toHaveBeenCalledOnce();
  });

  it("oyun sırasında yüklenmez; ana ekrana dönünce yüklenir", () => {
    const s = setup({ idle: false });
    s.newVersion();
    s.changed();
    vi.advanceTimersByTime(SETTLE_MS * 3);
    expect(s.reload).not.toHaveBeenCalled();
    s.state.idle = true;
    s.changed();
    // Hemen yeni bir ekran açılırsa vazgeçilir.
    s.state.idle = false;
    s.changed();
    vi.advanceTimersByTime(SETTLE_MS * 3);
    expect(s.reload).not.toHaveBeenCalled();
    s.state.idle = true;
    s.changed();
    vi.advanceTimersByTime(SETTLE_MS);
    expect(s.reload).toHaveBeenCalledOnce();
  });

  it("ilk kurulum yenileme sayılmaz, sonraki sürüm sayılır", () => {
    const s = setup({ controlled: false });
    s.newVersion();
    vi.advanceTimersByTime(SETTLE_MS * 3);
    expect(s.reload).not.toHaveBeenCalled();
    s.newVersion();
    vi.advanceTimersByTime(SETTLE_MS);
    expect(s.reload).toHaveBeenCalledOnce();
  });

  it("uygulama öne gelince en sık yarım saatte bir sorulur", async () => {
    const s = setup();
    await Promise.resolve();
    s.visible();
    expect(s.update).not.toHaveBeenCalled();
    s.state.now = UPDATE_CHECK_MS;
    s.visible();
    s.visible();
    expect(s.update).toHaveBeenCalledOnce();
    s.detach();
    s.state.now *= 3;
    s.visible();
    expect(s.update).toHaveBeenCalledOnce();
  });
});
