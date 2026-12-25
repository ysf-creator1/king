import { beforeEach, describe, expect, it } from "vitest";
import type { NotePayload, Outbox } from "./outbox";
import { feedbackStore, mergeNotes, newsOf, type FeedbackNote } from "./store";
import { createSync, type SyncDeps } from "./sync";

function box(): Outbox & { data: Map<string, NotePayload> } {
  const data = new Map<string, NotePayload>();
  return { data, put: async (id, p) => void data.set(id, p), get: async (id) => data.get(id) ?? null, remove: async (id) => void data.delete(id) };
}
const add = (text: string) => feedbackStore.getState().add({ kind: "idea", where: null, text });
const statuses = () => feedbackStore.getState().notes.map((n) => n.status);

function setup(answer: (url: string, body: Record<string, unknown>) => { status: number; body?: unknown }, over: Partial<SyncDeps> = {}) {
  const outbox = box();
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const sync = createSync({
    endpoint: "https://x/api/not",
    store: feedbackStore,
    outbox,
    owner: () => "a".repeat(32),
    version: () => "v",
    online: () => true,
    post: async (url, body) => {
      calls.push({ url, body: body as Record<string, unknown> });
      const r = answer(url, body as Record<string, unknown>);
      return { status: r.status, json: async () => r.body };
    },
    ...over,
  });
  return { sync, outbox, calls };
}

beforeEach(() => {
  localStorage.clear();
  feedbackStore.setState({ notes: [] });
});

describe("Dayı'ya söyle: gönderme", () => {
  it("bekleyen notlar eskiden yeniye gider, ekleri silinir", async () => {
    const { sync, outbox, calls } = setup(() => ({ status: 200 }));
    const first = add("bir");
    add("iki");
    await outbox.put(first, { name: "Ayşe", voice: { data: "AAAA", mime: "audio/mp4;codecs=mp4a.40.2" }, photo: "/9j/", table: { a: 1 } });
    await sync.send();
    expect(calls.map((c) => c.body.metin)).toEqual(["bir", "iki"]);
    expect(calls[0]!.body).toMatchObject({ id: first, ad: "Ayşe", ses: { veri: "AAAA", tip: "audio/mp4" }, foto: { veri: "/9j/", tip: "image/jpeg" }, masa: { a: 1 } });
    expect(statuses()).toEqual(["sent", "sent"]);
    expect(outbox.data.size).toBe(0);
  });

  it("sunucu yanıt vermezse not bekler, sonra gider; reddedilen not 'gönderilemedi' olur", async () => {
    let status = 503;
    const { sync, outbox } = setup(() => ({ status }));
    const id = add("bir");
    await outbox.put(id, { name: "" });
    await sync.send();
    expect(statuses()).toEqual(["queued"]);
    expect(outbox.data.size).toBe(1);
    status = 200;
    await sync.send();
    expect(statuses()).toEqual(["sent"]);
    add("iki");
    status = 400;
    await sync.send();
    expect(statuses()).toEqual(["failed", "sent"]);
  });

  it("internet yokken, sunucu ayarsızken ve hiç not yokken istek atılmaz", async () => {
    const empty = setup(() => ({ status: 200 }));
    await empty.sync.send();
    await empty.sync.ask();
    expect(empty.calls).toEqual([]);
    add("bir");
    for (const over of [{ online: () => false }, { endpoint: null }]) {
      const { sync, calls } = setup(() => ({ status: 200 }), over);
      await sync.send();
      await sync.ask();
      expect(calls).toEqual([]);
    }
  });

  it("cevap gelince haber olur, aynı cevap ikinci kez haber olmaz", async () => {
    const id = add("bir");
    feedbackStore.getState().setStatus(id, "sent");
    const { sync, calls } = setup(() => ({ status: 200, body: { notlar: [{ id, durum: "yapildi", okundu: true, cevap: "Oldu" }] } }));
    await sync.ask();
    expect(calls[0]).toEqual({ url: "https://x/api/not/benim", body: { sahip: "a".repeat(32) } });
    expect(newsOf(feedbackStore.getState().notes)).toMatchObject({ id, status: "done", reply: "Oldu" });
    feedbackStore.getState().markSeen();
    await sync.ask();
    expect(newsOf(feedbackStore.getState().notes)).toBeNull();
  });

  it("okundu ve yapılacak haber sayılmaz; kaldırılan cevap silinir; bekleyen nota dokunulmaz", () => {
    const note: FeedbackNote = { id: "1", kind: "bug", where: null, text: "x", at: 0, status: "sent", seen: true, reply: "eski" };
    const [read] = mergeNotes([note], [{ id: "1", durum: "yeni", okundu: true }]);
    expect(read).toMatchObject({ status: "read", seen: true });
    expect(read).not.toHaveProperty("reply");
    expect(mergeNotes([note], [{ id: "1", durum: "yapilacak", cevap: "eski" }])[0]).toMatchObject({ status: "planned", seen: true });
    const waiting = [{ ...note, status: "queued" as const }];
    expect(mergeNotes(waiting, [{ id: "1", durum: "yapildi" }])).toBe(waiting);
  });
});
