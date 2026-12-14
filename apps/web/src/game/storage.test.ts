import { describe, expect, it } from "vitest";
import { createMemoryStore, serialWriter, type KeyValueStore } from "./storage";

/** Her yazmayı sayan ve yavaş çalışan depo. */
function slowStore(): KeyValueStore & { writes: unknown[] } {
  const inner = createMemoryStore();
  const writes: unknown[] = [];
  const later = () => new Promise((r) => setTimeout(r, 5));
  return {
    writes,
    get: (k) => inner.get(k),
    set: async (k, v) => {
      await later();
      writes.push(v);
      await inner.set(k, v);
    },
    delete: async (k) => {
      await later();
      writes.push("<sil>");
      await inner.delete(k);
    },
  };
}

describe("kayıt yazıcısı", () => {
  it("son değeri yazar, aradaki bekleyenleri atlar", async () => {
    const kv = slowStore();
    const w = serialWriter(kv, "k");
    for (let i = 1; i <= 50; i++) void w.save(i);
    await w.flush();
    expect(await kv.get("k")).toBe(50);
    expect(kv.writes).toEqual([1, 50]);
  });

  it("kayıtların ardından gelen silme hemen uygulanır", async () => {
    const kv = slowStore();
    const w = serialWriter(kv, "k");
    for (let i = 1; i <= 20; i++) void w.save(i);
    void w.clear();
    await w.flush();
    expect(await kv.get("k")).toBeUndefined();
    expect(kv.writes).toEqual([1, "<sil>"]);
  });

  it("bir yazma hata verse de sonrakiler yazılır", async () => {
    const inner = createMemoryStore();
    let fail = true;
    const kv: KeyValueStore = {
      ...inner,
      set: async (k, v) => {
        if (fail) {
          fail = false;
          throw new Error("disk dolu");
        }
        await inner.set(k, v);
      },
    };
    const w = serialWriter(kv, "k");
    const warn = console.warn;
    console.warn = () => {};
    try {
      await w.save(1);
      await w.save(2);
    } finally {
      console.warn = warn;
    }
    expect(await kv.get("k")).toBe(2);
  });
});
