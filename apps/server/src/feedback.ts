/**
 * "Dayı'ya söyle" notları (uygulamadaki karşılığı: apps/web/src/feedback/). Yollar:
 *
 *   POST /api/not               oyuncunun notu (text/plain JSON; aynı kimlik ikinci kez gelirse yeniden yazılmaz)
 *   POST /api/not/benim         {sahip}: o telefonun notlarının durumu ve cevapları
 *   GET  /api/defter            Dayı'nın defteri (sayfa; veri içermez, anahtarı sorar)
 *   GET  /api/defter/veri       bütün notlar                      ┐
 *   POST /api/defter/guncelle   {id, durum, cevap} ya da {id, sil} ├ "X-Anahtar" başlığı gerekir
 *   GET  /api/defter/dosya/ID/ses|foto                            ┘
 *
 * Kayıt: DIR/defter/ID.json, ID.ses, ID.foto, ID.masa.json. Anahtar: DIR/defter-anahtar.txt (ilk açılışta oluşur).
 * `sahip` telefonun gizli kodudur; yalnız özeti saklanır. IP saklanmaz. Oyuncu metni güvenilmeyen veridir.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { systemOf } from "./usage.js";

const MAX_BODY = 5 * 1024 * 1024;
const MAX_SMALL_BODY = 16 * 1024;
const MAX_VOICE = 1_500_000;
const MAX_PHOTO = 1_500_000;
const MAX_TABLE = 300_000;
/** Aynı anda okunan en çok not gövdesi (bellek). */
const MAX_INFLIGHT = 8;
/** Bir saatte: IP başına not, IP başına durum sorusu, bütün sunucuda not. */
const NOTES_PER_IP = 40;
const ASKS_PER_IP = 600;
const NOTES_TOTAL = 400;
const MAX_NOTES = 5000;
const MAX_TOTAL_BYTES = 2 * 1024 ** 3;
const HOUR = 3600e3;

export const NOTE_STATES = ["yeni", "yapilacak", "yapildi", "kalsin"] as const;
export type NoteState = (typeof NOTE_STATES)[number];

export interface StoredNote {
  readonly id: string;
  /** Telefonun gizli kodunun özeti. */
  readonly sahip: string;
  readonly tur: "idea" | "bug";
  readonly yer: string | null;
  readonly metin: string;
  readonly ad: string;
  readonly z: string;
  readonly cihaz: string;
  readonly ses?: string;
  readonly sesMs?: number;
  readonly foto?: string;
  readonly masa?: true;
  readonly okundu?: true;
  readonly durum: NoteState;
  readonly cevap?: string;
  readonly boy: number;
}

export interface FeedbackOptions {
  readonly dir: string;
  readonly page: string | URL;
  readonly allowedOrigins?: readonly string[];
  readonly now?: () => number;
  readonly wrongKeyDelayMs?: number;
}

export interface Feedback {
  handle(req: IncomingMessage, res: ServerResponse, ip: string): boolean;
  readonly key: string;
  close(): void;
}

interface Media {
  readonly bytes: Buffer;
  readonly mime: string;
}

export interface ParsedNote {
  readonly note: Omit<StoredNote, "z" | "cihaz" | "durum" | "boy">;
  readonly surum: string;
  readonly voice: Media | null;
  readonly photo: Media | null;
  readonly table: string | null;
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const OWNER = /^[0-9a-f]{32}$/;
const VOICE_MIME = /^audio\/(mp4|webm|ogg)(;codecs=[a-z0-9.,"]{1,30})?$/;
const hashOwner = (owner: string) => createHash("sha256").update(`dayi:${owner}`).digest("hex").slice(0, 32);
/** Satır sonu dışındaki denetim karakterleri atılır. */
// eslint-disable-next-line no-control-regex
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, max) : "");

function media(raw: unknown, max: number, mimeOk: (mime: string) => boolean): Media | null | "bad" {
  if (raw === undefined || raw === null) return null;
  const { veri, tip } = raw as { veri?: unknown; tip?: unknown };
  if (typeof veri !== "string" || typeof tip !== "string" || !mimeOk(tip) || !/^[A-Za-z0-9+/]+={0,2}$/.test(veri)) return "bad";
  const bytes = Buffer.from(veri, "base64");
  return bytes.length === 0 || bytes.length > max ? "bad" : { bytes, mime: tip };
}

/** Gelen gövdeyi denetler; geçersizse null. */
export function parseNote(raw: unknown): ParsedNote | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !ID.test(r.id) || typeof r.sahip !== "string" || !OWNER.test(r.sahip)) return null;
  if (r.tur !== "idea" && r.tur !== "bug") return null;
  const voice = media(r.ses, MAX_VOICE, (m) => VOICE_MIME.test(m));
  const photo = media(r.foto, MAX_PHOTO, (m) => m === "image/jpeg");
  if (voice === "bad" || photo === "bad") return null;
  // JPEG değilse resim diye saklanmaz.
  if (photo && !(photo.bytes[0] === 0xff && photo.bytes[1] === 0xd8)) return null;
  const metin = text(r.metin, 1000);
  if (metin === "" && !voice && !photo) return null;
  const table = r.masa === undefined || r.masa === null ? null : JSON.stringify(r.masa);
  const keepTable = table !== null && table.length <= MAX_TABLE;
  const ms = typeof r.sesMs === "number" && Number.isFinite(r.sesMs) ? Math.min(60_000, Math.max(0, Math.round(r.sesMs))) : 0;
  return {
    note: {
      id: r.id,
      sahip: hashOwner(r.sahip),
      tur: r.tur,
      yer: typeof r.yer === "string" && /^[A-Za-z]{1,24}$/.test(r.yer) ? r.yer : null,
      metin,
      ad: text(r.ad, 16),
      ...(voice ? { ses: voice.mime, sesMs: ms } : {}),
      ...(photo ? { foto: photo.mime } : {}),
      ...(keepTable ? { masa: true as const } : {}),
    },
    surum: text(r.surum, 40),
    voice,
    photo,
    table: keepTable ? table : null,
  };
}

export function createFeedback(options: FeedbackOptions): Feedback {
  const now = options.now ?? Date.now;
  const dir = join(options.dir, "defter");
  const keyFile = join(options.dir, "defter-anahtar.txt");
  const origins = options.allowedOrigins?.filter((o) => o.length > 0) ?? [];
  mkdirSync(dir, { recursive: true });

  const key = (() => {
    if (existsSync(keyFile)) {
      const existing = readFileSync(keyFile, "utf8").trim();
      if (existing.length >= 16) return existing;
    }
    const fresh = randomBytes(18).toString("base64url");
    writeFileSync(keyFile, `${fresh}\n`, { mode: 0o600 });
    console.log(`[defter] yeni anahtar: ${keyFile}`);
    return fresh;
  })();

  const write = (name: string, data: string | Buffer) => {
    const path = join(dir, name);
    writeFileSync(`${path}.tmp`, data, { mode: 0o600 });
    renameSync(`${path}.tmp`, path);
  };
  const remove = (name: string) => {
    if (existsSync(join(dir, name))) unlinkSync(join(dir, name));
  };

  const notes = new Map<string, StoredNote>();
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".json") || name.endsWith(".masa.json")) continue;
    try {
      const note = JSON.parse(readFileSync(join(dir, name), "utf8")) as StoredNote;
      if (`${note.id}.json` === name) notes.set(note.id, note);
    } catch (error) {
      console.error("[defter] okunamadı", name, error);
    }
  }
  let total = [...notes.values()].reduce((sum, n) => sum + n.boy, 0);
  const save = (note: StoredNote) => {
    write(`${note.id}.json`, JSON.stringify(note));
    notes.set(note.id, note);
  };

  const hits = new Map<string, number>();
  const timer = setInterval(() => hits.clear(), HOUR);
  timer.unref();
  const over = (bucket: string, limit: number) => {
    const n = (hits.get(bucket) ?? 0) + 1;
    hits.set(bucket, n);
    return n > limit;
  };

  let inflight = 0;
  /** Gövdeyi okur ve JSON'a çevirir; büyükse 413, bozuksa 400 yanıtlar. */
  const readJson = (req: IncomingMessage, max: number, reply: (status: number, body: unknown) => void, done: (body: unknown) => void) => {
    let size = 0;
    let ended = false;
    let chunks: Buffer[] = [];
    inflight++;
    const finish = () => {
      if (ended) return false;
      ended = true;
      inflight--;
      return true;
    };
    req.on("data", (c: Buffer) => {
      if (ended) return;
      size += c.length;
      if (size <= max) return void chunks.push(c);
      chunks = [];
      finish();
      reply(413, { hata: "çok büyük" });
      req.resume();
    });
    req.on("close", finish);
    req.on("error", finish);
    req.on("end", () => {
      if (!finish()) return;
      let body: unknown;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        return reply(400, { hata: "bozuk" });
      }
      try {
        done(body);
      } catch (error) {
        console.error("[defter]", error);
        reply(500, { hata: "kaydedilemedi" });
      }
    });
  };

  const receive = (body: unknown, ua: string, ip: string, reply: (status: number, body: unknown) => void) => {
    const parsed = parseNote(body);
    if (!parsed) return reply(400, { hata: "geçersiz" });
    const { note, voice, photo, table } = parsed;
    const old = notes.get(note.id);
    if (old) return old.sahip === note.sahip ? reply(200, { tamam: true }) : reply(409, { hata: "kimlik dolu" });
    const boy = note.metin.length + (voice?.bytes.length ?? 0) + (photo?.bytes.length ?? 0) + (table?.length ?? 0);
    if (over(`not:${ip}`, NOTES_PER_IP) || over("not", NOTES_TOTAL)) return reply(429, { hata: "çok sık" });
    if (notes.size >= MAX_NOTES || total + boy > MAX_TOTAL_BYTES) return reply(503, { hata: "defter dolu" });
    if (voice) write(`${note.id}.ses`, voice.bytes);
    if (photo) write(`${note.id}.foto`, photo.bytes);
    if (table) write(`${note.id}.masa.json`, table);
    const { os, tarayici } = systemOf(ua);
    save({ ...note, z: new Date(now()).toISOString(), cihaz: [os, tarayici, parsed.surum && `sürüm ${parsed.surum}`].filter(Boolean).join(" · "), durum: "yeni", boy });
    total += boy;
    reply(200, { tamam: true });
  };

  const mine = (body: unknown, reply: (status: number, body: unknown) => void) => {
    const owner = (body as { sahip?: unknown } | null)?.sahip;
    if (typeof owner !== "string" || !OWNER.test(owner)) return reply(400, { hata: "geçersiz" });
    const sahip = hashOwner(owner);
    const list = [...notes.values()].filter((n) => n.sahip === sahip).map((n) => ({ id: n.id, durum: n.durum, okundu: n.okundu === true, ...(n.cevap ? { cevap: n.cevap } : {}) }));
    reply(200, { notlar: list });
  };

  const update = (body: unknown, reply: (status: number, body: unknown) => void) => {
    const { id, durum, cevap, sil } = (body ?? {}) as { id?: unknown; durum?: unknown; cevap?: unknown; sil?: unknown };
    const note = typeof id === "string" ? notes.get(id) : undefined;
    if (!note) return reply(404, { hata: "not yok" });
    if (sil === true) {
      for (const end of ["ses", "foto", "masa.json", "json"]) remove(`${note.id}.${end}`);
      notes.delete(note.id);
      total -= note.boy;
      return reply(200, { tamam: true });
    }
    if (!NOTE_STATES.includes(durum as NoteState)) return reply(400, { hata: "geçersiz durum" });
    const { cevap: before, ...rest } = note;
    const answer = cevap === undefined ? before : text(cevap, 500);
    save({ ...rest, durum: durum as NoteState, ...(answer ? { cevap: answer } : {}) });
    reply(200, { tamam: true });
  };

  const sameKey = (a: unknown) => {
    const x = Buffer.from(String(a ?? ""));
    const y = Buffer.from(key);
    return x.length === y.length && timingSafeEqual(x, y);
  };

  return {
    key,
    close: () => clearInterval(timer),
    handle(req, res, ip) {
      const path = (req.url ?? "").split("?")[0]!.replace(/\/+$/, "");
      const isNote = path === "/api/not" || path === "/api/not/benim";
      if (!isNote && path !== "/api/defter" && !path.startsWith("/api/defter/")) return false;
      const head: Record<string, string> = { "cache-control": "no-store", "x-robots-tag": "noindex", "referrer-policy": "no-referrer", "x-content-type-options": "nosniff" };
      const origin = req.headers.origin;
      if (isNote && typeof origin === "string" && (origins.length === 0 || origins.includes(origin)))
        Object.assign(head, { "access-control-allow-origin": origin, "access-control-allow-methods": "POST", "access-control-allow-headers": "content-type", vary: "Origin" });
      const reply = (status: number, body: unknown) => {
        if (res.headersSent) return;
        res.writeHead(status, { ...head, "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify(body));
      };

      if (isNote) {
        if (req.method === "OPTIONS") {
          res.writeHead(204, head);
          res.end();
        } else if (req.method !== "POST") reply(405, { hata: "POST" });
        else if (path === "/api/not/benim") {
          if (over(`sor:${ip}`, ASKS_PER_IP)) reply(429, { hata: "çok sık" });
          else readJson(req, MAX_SMALL_BODY, reply, (body) => mine(body, reply));
        } else if (inflight >= MAX_INFLIGHT) reply(503, { hata: "meşgul" });
        else readJson(req, MAX_BODY, reply, (body) => receive(body, String(req.headers["user-agent"] ?? ""), ip, reply));
        return true;
      }

      if (path === "/api/defter" && req.method === "GET") {
        readFile(options.page).then(
          (page) => {
            res.writeHead(200, {
              ...head,
              "content-type": "text/html; charset=utf-8",
              "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src blob:; media-src blob:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
            });
            res.end(page);
          },
          () => reply(500, { hata: "sayfa yok" }),
        );
        return true;
      }
      if (!sameKey(req.headers["x-anahtar"])) {
        setTimeout(() => reply(401, { hata: "anahtar yanlış" }), options.wrongKeyDelayMs ?? 800);
        return true;
      }
      const file = /^\/api\/defter\/dosya\/([0-9a-f-]{36})\/(ses|foto)$/.exec(path);
      if (path === "/api/defter/veri" && req.method === "GET") {
        const list = [...notes.values()].sort((a, b) => b.z.localeCompare(a.z));
        reply(200, { notlar: list.map(({ sahip: _sahip, ...n }) => n) });
        // Defter açıldı: yeni notlar oyuncuda "Okundu" görünür.
        for (const n of list) if (!n.okundu) save({ ...n, okundu: true });
      } else if (path === "/api/defter/guncelle" && req.method === "POST") readJson(req, MAX_SMALL_BODY, reply, (body) => update(body, reply));
      else if (file && req.method === "GET") {
        const mime = notes.get(file[1]!)?.[file[2] as "ses" | "foto"];
        if (!mime) reply(404, { hata: "dosya yok" });
        else
          readFile(join(dir, `${file[1]}.${file[2]}`)).then(
            (bytes) => {
              res.writeHead(200, { ...head, "content-type": mime, "content-security-policy": "sandbox; default-src 'none'" });
              res.end(bytes);
            },
            () => reply(404, { hata: "dosya yok" }),
          );
      } else reply(404, { hata: "yok" });
      return true;
    },
  };
}
