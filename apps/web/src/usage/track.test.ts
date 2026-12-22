import { describe, expect, it } from "vitest";
import { BATCH, MAX_QUEUE, createTracker, usage, usageEndpoint, type TrackerDeps } from "./track";

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

function deps(over: Partial<TrackerDeps> = {}) {
  const sent: string[] = [];
  const base: TrackerDeps = {
    endpoint: "https://x/api/olay",
    storage: memory(),
    now: () => 1000,
    send: (_url, body) => (sent.push(body), true),
    online: () => true,
    randomHex: () => "a1b2c3d4e5f6",
  };
  return { deps: { ...base, ...over }, sent };
}

describe("kullanım kayıtları: kuyruk", () => {
  it("testte ve sunucu adresi yokken kapalı: birikmez, gönderilmez", () => {
    expect(usage().enabled).toBe(false);
    const { deps: d, sent } = deps({ endpoint: null });
    const tracker = createTracker(d);
    tracker.track("acilis");
    tracker.flush();
    expect(tracker.pending()).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("olaylar birikir, internet yokken gönderilmez, gelince cihaz koduyla toplu gider", () => {
    let online = false;
    const { deps: d, sent } = deps({ online: () => online });
    const tracker = createTracker(d);
    expect(tracker.firstVisit).toBe(true);
    tracker.track("basla", { g: "okey", devam: false, bos: undefined });
    tracker.flush();
    expect(sent).toEqual([]);
    expect(tracker.pending()).toEqual([{ tur: "basla", t: 1000, g: "okey", devam: false }]);
    online = true;
    tracker.flush();
    expect(JSON.parse(sent[0]!)).toEqual({ cihaz: "a1b2c3d4e5f6", olaylar: [{ tur: "basla", t: 1000, g: "okey", devam: false }] });
    expect(tracker.pending()).toEqual([]);
  });

  it("kuyruk ve cihaz kodu yeniden açılışta kalır; ikinci açılış ilk değildir", () => {
    const storage = memory();
    const { deps: d } = deps({ storage, online: () => false });
    createTracker(d).track("acilis");
    const again = createTracker({ ...d, randomHex: () => "ffffffffffff" });
    expect(again.firstVisit).toBe(false);
    expect(again.pending()).toHaveLength(1);
    expect(JSON.parse(storage.data.get("king.usage")!).device).toBe("a1b2c3d4e5f6");
  });

  it("tarayıcı gönderimi reddederse olaylar kuyrukta kalır; fazlası en eskiden düşer; parça parça gönderilir", () => {
    let accept = false;
    const { deps: d, sent } = deps({ send: (_u, body) => (accept ? (sent.push(body), true) : false) });
    const tracker = createTracker(d);
    for (let i = 0; i < MAX_QUEUE + 10; i++) tracker.track("ekran", { i });
    tracker.flush();
    expect(tracker.pending()).toHaveLength(MAX_QUEUE);
    expect(tracker.pending()[0]).toMatchObject({ i: 10 });
    accept = true;
    tracker.flush();
    expect(sent).toHaveLength(Math.ceil(MAX_QUEUE / BATCH));
    expect(tracker.pending()).toEqual([]);
  });

  it("sunucu adresinden olay adresi", () => {
    expect(usageEndpoint("wss://oyunhane.example.org/ws")).toBe("https://oyunhane.example.org/api/olay");
    expect(usageEndpoint("ws://localhost:8787/ws")).toBe("http://localhost:8787/api/olay");
    expect(usageEndpoint(null)).toBeNull();
    expect(usageEndpoint("bozuk")).toBeNull();
  });
});
