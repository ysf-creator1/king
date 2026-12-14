import { describe, expect, it } from "vitest";
import { localStorageSlot, memorySlot } from "./saveSlot";

/** Bellekte çalışan, istenirse yazmada hata veren Storage. */
function fakeStorage(failWrites = false): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => {
      if (failWrites) throw new DOMException("dolu", "QuotaExceededError");
      data.set(k, v);
    },
  };
}

describe("kayıt yuvası", () => {
  it.each([
    ["localStorage", () => localStorageSlot("k", fakeStorage())],
    ["bellek", () => memorySlot()],
  ])("%s: yazar, okur, siler; okunan değer kopyadır", (_name, make) => {
    const slot = make();
    expect(slot.load()).toBeUndefined();
    const value = { a: [1, 2], b: "x" };
    slot.save(value);
    expect(slot.load()).toEqual(value);
    expect(slot.load()).not.toBe(value);
    slot.clear();
    expect(slot.load()).toBeUndefined();
  });

  it("bozuk JSON ve yazma hatası oyunu durdurmaz", () => {
    const storage = fakeStorage();
    storage.setItem("k", "{bozuk");
    const warn = console.warn;
    console.warn = () => {};
    try {
      expect(localStorageSlot("k", storage).load()).toBeUndefined();
      expect(() => localStorageSlot("k", fakeStorage(true)).save({ a: 1 })).not.toThrow();
    } finally {
      console.warn = warn;
    }
  });
});
