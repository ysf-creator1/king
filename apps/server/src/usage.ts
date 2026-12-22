/**
 * Kullanım kayıtları ve canlı rapor (uygulamadaki karşılığı: apps/web/src/usage/). Yollar:
 *
 *   POST /api/olay        uygulamadan toplu olaylar: {cihaz, olaylar: [...]} (text/plain JSON, sendBeacon)
 *   GET  /api/rapor       rapor sayfası (veri içermez; anahtarı sorar)
 *   GET  /api/rapor/veri  olaylar + yaklaşık konum (JSON); "X-Anahtar" başlığı gerekir
 *
 * Kayıt: DIR/olaylar/YYYY-MM-DD.jsonl (olayın UTC günü), 400 gün saklanır. Ad ya da hesap yok; tam IP saklanmaz
 * (IPv4 a.b.c.0, IPv6 ilk 3 bölüm). Rapor anahtarı: DIR/rapor-anahtar.txt (ilk açılışta oluşur).
 * Konum: DB-IP Lite şehir veritabanı (DIR/geo/dbip-city-lite.mmdb, ayda bir yenilenir; CC BY 4.0).
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { appendFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { get as httpsGet } from "node:https";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { createGunzip } from "node:zlib";
import { Reader, type CityResponse } from "maxmind";

/** Uygulamanın gönderdiği olay türleri (apps/web/src/usage/watch.ts); başkası atılır. */
export const USAGE_TYPES = new Set(["acilis", "ekran", "basla", "bitti", "birakti", "oda", "sure", "oturum", "ayar", "tepki", "ses", "mikrofon", "hata_js", "kurulum"]);
const KEEP_DAYS = 400;
const DAY = 864e5;
/** Telefonda biriken olaylar geç gelebilir: bu kadar eski anı kabul edilir, daha eskisi geliş anına yazılır. */
const MAX_AGE_MS = 45 * DAY;
const MAX_BODY = 96 * 1024;
const MAX_EVENTS = 200;
/** IP başına 10 dakikada en çok olay (kahvehanede birçok telefon aynı adresten gelir). */
const RATE_PER_IP = 4000;

export interface UsageOptions {
  /** Kayıt klasörü (yayında /var/lib/oyunhane). */
  readonly dir: string;
  /** Rapor sayfasının dosyası. */
  readonly page: string | URL;
  /** Olay gönderebilecek tarayıcı kaynakları; boşsa hepsi. */
  readonly allowedOrigins?: readonly string[];
  /** Konum veritabanını indir ve kullan (testlerde kapalı). */
  readonly geo?: boolean;
  readonly now?: () => number;
  /** Anahtar yanlışsa yanıt gecikmesi (tahmin denemelerini yavaşlatır). */
  readonly wrongKeyDelayMs?: number;
}

export interface Usage {
  /** İstek bu modülün yollarından biriyse yanıtlar ve true döner. */
  handle(req: IncomingMessage, res: ServerResponse, ip: string): boolean;
  /** Bekleyen satırları diske yazar. */
  flush(): void;
  readonly key: string;
  close(): void;
}

export type UsageEvent = Record<string, string | number | boolean>;

/** IPv4 a.b.c.0, IPv6 ilk 3 bölüm. */
export function shortIp(ip: string): string {
  const plain = ip.replace(/^::ffff:/, "");
  if (/^\d+\.\d+\.\d+\.\d+$/.test(plain)) return plain.replace(/\.\d+$/, ".0");
  if (plain.includes(":")) return `${plain.split(":").slice(0, 3).join(":")}::`;
  return "";
}

/** Tarayıcı kimliğinden işletim sistemi ve tarayıcı. */
export function systemOf(ua: string): { os: string; tarayici: string } {
  const os = /iPhone|iPod/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /CrOS/.test(ua) ? "ChromeOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Diğer";
  const tarayici = /SamsungBrowser/.test(ua) ? "Samsung" : /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Diğer";
  return { os, tarayici };
}

/** Yalnız düz alanlar: kısa anahtar, kısa metin, sonlu sayı, doğru/yanlış. Türü bilinmeyen olay null. */
export function cleanEvent(raw: unknown, device: string, now: number): UsageEvent | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const tur = String(input.tur ?? "");
  if (!USAGE_TYPES.has(tur)) return null;
  const out: UsageEvent = {};
  let n = 0;
  for (const [k, v] of Object.entries(input)) {
    if (k === "tur" || k === "t" || k === "z" || k === "ip" || k === "cihaz" || !/^[a-z0-9_]{1,16}$/.test(k) || ++n > 24) continue;
    if (typeof v === "string") out[k] = v.slice(0, 40);
    else if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.round(v * 100) / 100;
    else if (typeof v === "boolean") out[k] = v;
  }
  const t = typeof input.t === "number" && input.t > now - MAX_AGE_MS && input.t < now + 10 * 60e3 ? input.t : now;
  out.tur = tur;
  out.z = new Date(t).toISOString();
  if (/^[0-9a-f]{12}$/.test(device)) out.cihaz = device;
  return out;
}

const COUNTRY: Record<string, string> = { Turkey: "Türkiye", Türkiye: "Türkiye", Germany: "Almanya", Netherlands: "Hollanda", "The Netherlands": "Hollanda", "United States": "ABD", "United Kingdom": "İngiltere", France: "Fransa", Sweden: "İsveç", Azerbaijan: "Azerbaycan", Cyprus: "Kıbrıs", Austria: "Avusturya", Belgium: "Belçika", Switzerland: "İsviçre" };
const CITY: Record<string, string> = { Istanbul: "İstanbul", Izmir: "İzmir", Igdir: "Iğdır" };
const trName = (s: string | undefined) => {
  const name = String(s ?? "").replace(/ Province$/, "");
  return CITY[name] ?? name;
};

export function createUsage(options: UsageOptions): Usage {
  const now = options.now ?? Date.now;
  const events = join(options.dir, "olaylar");
  const geoFile = join(options.dir, "geo", "dbip-city-lite.mmdb");
  const keyFile = join(options.dir, "rapor-anahtar.txt");
  const origins = options.allowedOrigins?.filter((o) => o.length > 0) ?? [];
  mkdirSync(events, { recursive: true });

  const key = (() => {
    try {
      const existing = readFileSync(keyFile, "utf8").trim();
      if (existing.length >= 16) return existing;
    } catch {
      /* ilk açılış */
    }
    const fresh = randomBytes(18).toString("base64url");
    writeFileSync(keyFile, `${fresh}\n`, { mode: 0o600 });
    console.log(`[kayıt] yeni rapor anahtarı: ${keyFile}`);
    return fresh;
  })();

  // ---- yazma ----
  let buffer: [string, string][] = [];
  const flush = () => {
    if (buffer.length === 0) return;
    const byDay = new Map<string, string[]>();
    for (const [day, line] of buffer) byDay.set(day, [...(byDay.get(day) ?? []), line]);
    buffer = [];
    for (const [day, lines] of byDay) {
      try {
        appendFileSync(join(events, `${day}.jsonl`), lines.join(""));
      } catch (error) {
        console.error("[kayıt] yazılamadı", error);
      }
    }
  };
  const prune = () => {
    try {
      for (const name of readdirSync(events)) {
        const m = /^(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(name);
        if (m && now() - Date.parse(m[1]!) > KEEP_DAYS * DAY) unlinkSync(join(events, name));
      }
    } catch {
      /* bir sonraki turda */
    }
  };
  const timers = [setInterval(flush, 2000), setInterval(prune, 6 * 3600e3)];
  for (const t of timers) t.unref();
  prune();

  const hits = new Map<string, number>();
  timers.push(setInterval(() => hits.clear(), 10 * 60e3));
  timers.at(-1)!.unref();

  const receive = (req: IncomingMessage, res: ServerResponse, head: Record<string, string>, ip: string) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) req.destroy();
      else chunks.push(c);
    });
    req.on("end", () => {
      res.writeHead(204, head);
      res.end();
      let body: unknown;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        return;
      }
      const record = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : { olaylar: body };
      const list = Array.isArray(record.olaylar) ? record.olaylar : [record.olaylar];
      const device = typeof record.cihaz === "string" ? record.cihaz : "";
      const count = (hits.get(ip) ?? 0) + list.length;
      hits.set(ip, count);
      if (count > RATE_PER_IP) return;
      const at = now();
      const ipShort = shortIp(ip);
      let system: { os: string; tarayici: string } | null = null;
      for (const raw of list.slice(0, MAX_EVENTS)) {
        const event = cleanEvent(raw, device, at);
        if (!event) continue;
        if (event.tur === "acilis") Object.assign(event, (system ??= systemOf(String(req.headers["user-agent"] ?? ""))));
        if (ipShort) event.ip = ipShort;
        buffer.push([String(event.z).slice(0, 10), `${JSON.stringify(event)}\n`]);
      }
    });
  };

  // ---- konum ----
  let geo: Reader<CityResponse> | null = null;
  let geoAt = 0;
  const places = new Map<string, Record<string, string> | null>();
  const download = (url: string) =>
    new Promise<void>((resolve, reject) => {
      httpsGet(url, (r) => {
        if (r.statusCode !== 200) {
          r.resume();
          reject(new Error(`HTTP ${r.statusCode}`));
          return;
        }
        mkdirSync(join(options.dir, "geo"), { recursive: true });
        const tmp = `${geoFile}.tmp`;
        r.pipe(createGunzip())
          .pipe(createWriteStream(tmp))
          .on("finish", () => {
            renameSync(tmp, geoFile);
            resolve();
          })
          .on("error", reject);
      }).on("error", reject);
    });
  const loadGeo = async () => {
    if (!options.geo) return null;
    if (geo && now() - geoAt < DAY) return geo;
    try {
      if (!existsSync(geoFile) || now() - statSync(geoFile).mtimeMs > 35 * DAY) {
        const d = new Date(now());
        for (const back of [0, 1]) {
          const x = new Date(d.getFullYear(), d.getMonth() - back, 1);
          const month = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`;
          try {
            await download(`https://download.db-ip.com/free/dbip-city-lite-${month}.mmdb.gz`);
            break;
          } catch {
            /* geçen ayınkini dene */
          }
        }
      }
      if (existsSync(geoFile)) geo = new Reader<CityResponse>(readFileSync(geoFile));
    } catch (error) {
      console.error("[kayıt] konum veritabanı", error);
    }
    geoAt = now();
    places.clear();
    return geo;
  };
  const placeOf = (reader: Reader<CityResponse> | null, ip: string) => {
    if (!reader) return null;
    if (places.has(ip)) return places.get(ip)!;
    let out: Record<string, string> | null = null;
    try {
      const r = reader.get(ip.replace(/::$/, "::1").replace(/\.0$/, ".1"));
      if (r) {
        const country = r.country?.names.en ?? "";
        out = { sh: trName(r.city?.names.en) || "?", il: trName(r.subdivisions?.[0]?.names.en), ul: COUNTRY[country] ?? (country || "?") };
      }
    } catch {
      out = null;
    }
    places.set(ip, out);
    return out;
  };

  const readAll = (): UsageEvent[] => {
    flush();
    const out: UsageEvent[] = [];
    for (const name of readdirSync(events).sort()) {
      if (!name.endsWith(".jsonl")) continue;
      for (const line of readFileSync(join(events, name), "utf8").split("\n")) {
        if (!line) continue;
        try {
          out.push(JSON.parse(line) as UsageEvent);
        } catch {
          /* yarım satır */
        }
      }
    }
    return out;
  };
  const data = async () => {
    const reader = await loadGeo();
    const olaylar = readAll().map((e) => {
      const { ip, ...rest } = e;
      if (typeof ip !== "string") return rest;
      return { ...rest, ...placeOf(reader, ip), ag: createHash("sha256").update(ip).digest("hex").slice(0, 8) };
    });
    return { uretildi: new Date(now()).toISOString(), konum: reader !== null, olaylar };
  };

  const same = (a: unknown, b: string) => {
    const x = Buffer.from(String(a ?? ""));
    const y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
  };

  return {
    key,
    flush,
    close() {
      flush();
      for (const t of timers) clearInterval(t);
    },
    handle(req, res, ip) {
      const path = (req.url ?? "").split("?")[0]!.replace(/\/+$/, "");
      if (!path.startsWith("/api/")) return false;
      const origin = req.headers.origin;
      const head: Record<string, string> = { "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" };
      if (path === "/api/olay") {
        const allowed = typeof origin === "string" && (origins.length === 0 || origins.includes(origin));
        const cors = allowed ? { ...head, "access-control-allow-origin": origin, "access-control-allow-methods": "POST", "access-control-allow-headers": "content-type", vary: "Origin" } : head;
        if (req.method === "OPTIONS") {
          res.writeHead(204, cors);
          res.end();
        } else if (req.method === "POST") receive(req, res, cors, ip);
        else {
          res.writeHead(405, cors);
          res.end();
        }
        return true;
      }
      if (path === "/api/rapor" && req.method === "GET") {
        readFile(options.page).then(
          (page) => {
            res.writeHead(200, { ...head, "content-type": "text/html; charset=utf-8" });
            res.end(page);
          },
          () => {
            res.writeHead(500, head);
            res.end("rapor sayfası yok");
          },
        );
        return true;
      }
      if (path === "/api/rapor/veri" && req.method === "GET") {
        if (!same(req.headers["x-anahtar"], key)) {
          setTimeout(() => {
            res.writeHead(401, { ...head, "content-type": "application/json" });
            res.end('{"hata":"anahtar yanlış"}');
          }, options.wrongKeyDelayMs ?? 800);
          return true;
        }
        data().then(
          (d) => {
            res.writeHead(200, { ...head, "content-type": "application/json; charset=utf-8" });
            res.end(JSON.stringify(d));
          },
          (error: Error) => {
            res.writeHead(500, head);
            res.end(JSON.stringify({ hata: error.message }));
          },
        );
        return true;
      }
      return false;
    },
  };
}
