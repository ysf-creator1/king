import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { inlineDecider } from "../src/bots.js";
import { parseNote } from "../src/feedback.js";
import { startServer, type KingServer } from "../src/server.js";

const PAGE = new URL("../src/defter.html", import.meta.url);
const ORIGIN = "https://ysf-creator1.github.io";
const OWNER = "0123456789abcdef0123456789abcdef";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const note = (n: number, extra: object = {}) => ({ id: id(n), sahip: OWNER, tur: "bug", yer: "yuzBir", metin: "Aç çalışmadı", ad: "Ayşe", surum: "x", ...extra });
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
let server: KingServer | null = null;
let dir = "";
let base = "";

async function start(): Promise<void> {
  dir ||= mkdtempSync(join(tmpdir(), "oyunhane-defter-"));
  server = await startServer({ port: 0, host: "127.0.0.1", decide: inlineDecider, allowedOrigins: [ORIGIN], feedback: { dir, page: PAGE, wrongKeyDelayMs: 0 } });
  base = `http://127.0.0.1:${server.port}`;
}
const post = (path: string, body: unknown, headers: Record<string, string> = {}) => fetch(base + path, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { origin: ORIGIN, ...headers } });
const keyed = () => ({ "x-anahtar": server!.feedback!.key });
const list = async () => ((await (await fetch(`${base}/api/defter/veri`, { headers: keyed() })).json()) as { notlar: Record<string, unknown>[] }).notlar;
const mine = async (sahip = OWNER) => ((await (await post("/api/not/benim", { sahip })).json()) as { notlar: Record<string, unknown>[] }).notlar;

afterEach(async () => {
  await server?.close();
  server = null;
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
});

describe("Dayı'nın defteri", () => {
  it("not denetimi: boş, bozuk ya da resim olmayan içerik geçmez", () => {
    expect(parseNote(note(1))?.note).toMatchObject({ tur: "bug", yer: "yuzBir", metin: "Aç çalışmadı" });
    expect(parseNote(note(1, { metin: "  " }))).toBeNull();
    expect(parseNote(note(1, { id: "../../etc" }))).toBeNull();
    expect(parseNote(note(1, { sahip: "kisa" }))).toBeNull();
    expect(parseNote(note(1, { tur: "x" }))).toBeNull();
    expect(parseNote(note(1, { foto: { veri: Buffer.from("<svg>").toString("base64"), tip: "image/jpeg" } }))).toBeNull();
    expect(parseNote(note(1, { foto: { veri: "AAAA", tip: "text/html" } }))).toBeNull();
    expect(parseNote(note(1, { yer: "<b>" }))?.note.yer).toBeNull();
    expect(parseNote(note(1, { metin: "a".repeat(5000) }))?.note.metin).toHaveLength(1000);
  });

  it("not sesi, görüntüsü ve masasıyla saklanır; defter yalnız anahtarla açılır", async () => {
    await start();
    const sent = await post("/api/not", note(1, { ses: { veri: Buffer.from("ses").toString("base64"), tip: "audio/mp4" }, sesMs: 4000, foto: { veri: JPEG.toString("base64"), tip: "image/jpeg" }, masa: { a: 1 } }));
    expect(sent.status).toBe(200);
    expect(sent.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(readdirSync(join(dir, "defter")).sort()).toEqual([`${id(1)}.foto`, `${id(1)}.json`, `${id(1)}.masa.json`, `${id(1)}.ses`]);
    expect(readFileSync(join(dir, "defter", `${id(1)}.json`), "utf8")).not.toContain(OWNER);
    expect((await fetch(`${base}/api/defter/veri`)).status).toBe(401);
    expect((await fetch(`${base}/api/defter/dosya/${id(1)}/foto`)).status).toBe(401);
    expect((await post("/api/defter/guncelle", { id: id(1), durum: "yapildi" })).status).toBe(401);
    const [n] = await list();
    expect(n).toMatchObject({ id: id(1), durum: "yeni", ses: "audio/mp4", sesMs: 4000, foto: "image/jpeg", masa: true });
    expect(n).not.toHaveProperty("sahip");
    const photo = await fetch(`${base}/api/defter/dosya/${id(1)}/foto`, { headers: keyed() });
    expect(photo.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await photo.arrayBuffer())).toEqual(JPEG);
    const page = await fetch(`${base}/api/defter`);
    expect(page.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(await page.text()).toContain("Dayı'nın defteri");
  });

  it("aynı not iki kez gelirse bir kez yazılır; başkasının kimliği alınamaz", async () => {
    await start();
    await post("/api/not", note(1));
    expect((await post("/api/not", note(1, { metin: "başka" }))).status).toBe(200);
    expect((await post("/api/not", note(1, { sahip: "f".repeat(32) }))).status).toBe(409);
    expect((await list()).map((n) => n.metin)).toEqual(["Aç çalışmadı"]);
  });

  it("oyuncu yalnız kendi notunun durumunu ve cevabını görür; yeniden başlayınca kaybolmaz", async () => {
    await start();
    await post("/api/not", note(1));
    expect(await mine()).toEqual([{ id: id(1), durum: "yeni", okundu: false }]);
    await list();
    expect(await mine()).toEqual([{ id: id(1), durum: "yeni", okundu: true }]);
    expect((await post("/api/defter/guncelle", { id: id(1), durum: "yapildi", cevap: "Eline sağlık" }, keyed())).status).toBe(200);
    await server!.close();
    await start();
    expect(await mine()).toEqual([{ id: id(1), durum: "yapildi", okundu: true, cevap: "Eline sağlık" }]);
    expect(await mine("f".repeat(32))).toEqual([]);
    expect((await post("/api/defter/guncelle", { id: id(1), durum: "uydurma" }, keyed())).status).toBe(400);
    await post("/api/defter/guncelle", { id: id(1), sil: true }, keyed());
    expect(readdirSync(join(dir, "defter"))).toEqual([]);
  });

  it("sınırlar: büyük gövde 413, bozuk gövde 400, çok sık 429", async () => {
    await start();
    expect((await post("/api/not", "{")).status).toBe(400);
    expect((await post("/api/not/benim", "x".repeat(20_000))).status).toBe(413);
    const codes: number[] = [];
    for (let n = 1; n <= 41; n++) codes.push((await post("/api/not", note(n))).status);
    expect(codes.slice(0, 40).every((c) => c === 200)).toBe(true);
    expect(codes[40]).toBe(429);
  });
});
