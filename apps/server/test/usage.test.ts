import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { inlineDecider } from "../src/bots.js";
import { startServer, type KingServer } from "../src/server.js";
import { cleanEvent, shortIp, systemOf } from "../src/usage.js";

const PAGE = new URL("../src/rapor.html", import.meta.url);
const NOW = Date.parse("2026-12-20T10:00:00Z");
let server: KingServer | null = null;
let dir = "";

async function start(origins: string[] = ["https://ysf-creator1.github.io"]) {
  dir = mkdtempSync(join(tmpdir(), "oyunhane-kayit-"));
  server = await startServer({ port: 0, host: "127.0.0.1", decide: inlineDecider, allowedOrigins: origins, usage: { dir, page: PAGE, now: () => NOW, wrongKeyDelayMs: 0 } });
  return `http://127.0.0.1:${server.port}`;
}

afterEach(async () => {
  await server?.close();
  server = null;
  if (dir) rmSync(dir, { recursive: true, force: true });
});

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

describe("kullanım kayıtları: sunucu", () => {
  it("olay temizleme: bilinmeyen tür atılır, alanlar kısalır, eski/gelecek an geliş anına düşer", () => {
    expect(cleanEvent({ tur: "bilinmez" }, "", NOW)).toBeNull();
    expect(cleanEvent([1], "", NOW)).toBeNull();
    const e = cleanEvent({ tur: "basla", t: NOW - 3600e3, g: "okey".repeat(20), sn: 1.23456, ok: true, obj: { a: 1 }, "Kötü Anahtar": 1, ip: "x", z: "y" }, "a1b2c3d4e5f6", NOW)!;
    expect(e).toEqual({ tur: "basla", z: "2026-12-20T09:00:00.000Z", g: "okey".repeat(10), sn: 1.23, ok: true, cihaz: "a1b2c3d4e5f6" });
    expect(cleanEvent({ tur: "acilis", t: NOW - 60 * 864e5 }, "kisa", NOW)).toEqual({ tur: "acilis", z: new Date(NOW).toISOString() });
    expect(shortIp("85.100.20.31")).toBe("85.100.20.0");
    expect(shortIp("::ffff:85.100.20.31")).toBe("85.100.20.0");
    expect(shortIp("2a02:ff0:3:4::1")).toBe("2a02:ff0:3::");
    expect(systemOf(IPHONE)).toEqual({ os: "iPhone", tarayici: "Safari" });
  });

  it("olaylar düz metin gövdeyle gelir, güne göre yazılır; rapor verisi yalnız anahtarla, IP'siz", async () => {
    const base = await start();
    const body = JSON.stringify({ cihaz: "a1b2c3d4e5f6", olaylar: [{ tur: "acilis", t: NOW - 864e5, surum: "x" }, { tur: "basla", t: NOW, g: "okey" }, { tur: "uydurma" }] });
    const sent = await fetch(`${base}/api/olay`, { method: "POST", body, headers: { "content-type": "text/plain", origin: "https://ysf-creator1.github.io", "user-agent": IPHONE } });
    expect(sent.status).toBe(204);
    expect(sent.headers.get("access-control-allow-origin")).toBe("https://ysf-creator1.github.io");
    server!.usage!.flush();
    expect(readdirSync(join(dir, "olaylar")).sort()).toEqual(["2026-12-19.jsonl", "2026-12-20.jsonl"]);
    const line = JSON.parse(readFileSync(join(dir, "olaylar", "2026-12-19.jsonl"), "utf8"));
    expect(line).toMatchObject({ tur: "acilis", cihaz: "a1b2c3d4e5f6", os: "iPhone", tarayici: "Safari", ip: "127.0.0.0" });

    expect((await fetch(`${base}/api/rapor/veri`)).status).toBe(401);
    expect((await fetch(`${base}/api/rapor/veri`, { headers: { "x-anahtar": "yanlis" } })).status).toBe(401);
    const key = readFileSync(join(dir, "rapor-anahtar.txt"), "utf8").trim();
    expect(key).toBe(server!.usage!.key);
    const data = (await (await fetch(`${base}/api/rapor/veri`, { headers: { "x-anahtar": key } })).json()) as { konum: boolean; olaylar: Record<string, unknown>[] };
    expect(data.konum).toBe(false);
    expect(data.olaylar.map((e) => e.tur)).toEqual(["acilis", "basla"]);
    expect(data.olaylar[0]).not.toHaveProperty("ip");
    expect(data.olaylar[0]!.ag).toMatch(/^[0-9a-f]{8}$/);

    const page = await fetch(`${base}/api/rapor`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("Oyunhane");
  });

  it("izinsiz kaynağa CORS izni verilmez; bozuk gövde sessizce atılır; anahtar yeniden açılışta aynı", async () => {
    const base = await start();
    const res = await fetch(`${base}/api/olay`, { method: "POST", body: "{bozuk", headers: { origin: "https://kotu.example" } });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    server!.usage!.flush();
    expect(readdirSync(join(dir, "olaylar"))).toEqual([]);
    const key = server!.usage!.key;
    await server!.close();
    server = await startServer({ port: 0, host: "127.0.0.1", decide: inlineDecider, usage: { dir, page: PAGE } });
    expect(server.usage!.key).toBe(key);
  });

  it("400 günden eski kayıt silinir; kayıt verilmezse /api yolları yok", async () => {
    dir = mkdtempSync(join(tmpdir(), "oyunhane-kayit-"));
    const { mkdirSync } = await import("node:fs");
    mkdirSync(join(dir, "olaylar"), { recursive: true });
    writeFileSync(join(dir, "olaylar", "2025-01-01.jsonl"), "{}\n");
    writeFileSync(join(dir, "olaylar", "2026-06-01.jsonl"), "{}\n");
    server = await startServer({ port: 0, host: "127.0.0.1", decide: inlineDecider, usage: { dir, page: PAGE, now: () => NOW } });
    expect(existsSync(join(dir, "olaylar", "2025-01-01.jsonl"))).toBe(false);
    expect(existsSync(join(dir, "olaylar", "2026-06-01.jsonl"))).toBe(true);
    await server.close();
    server = await startServer({ port: 0, host: "127.0.0.1", decide: inlineDecider });
    expect((await fetch(`http://127.0.0.1:${server.port}/api/rapor`)).status).toBe(404);
  });
});
