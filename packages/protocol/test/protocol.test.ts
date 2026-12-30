import { CLASSIC_RULES, type TableRules } from "@king/engine/view";
import { describe, expect, it } from "vitest";
import {
  MAX_CLIENT_MESSAGE_BYTES,
  PROTOCOL_VERSION,
  VOICE_MAX_AUDIO_CHARS,
  cleanName,
  normalizeCode,
  parseClientMessage,
  parseServerMessage,
  REACTION_IDS,
  sanitizeRules,
} from "../src/index.js";

const msg = (value: unknown) => parseClientMessage(JSON.stringify(value));
const create = (patch: Record<string, unknown> = {}) => ({
  type: "create",
  v: PROTOCOL_VERSION,
  name: "Ayşe",
  rules: CLASSIC_RULES,
  botLevel: "medium",
  turnSeconds: 30,
  ...patch,
});

describe("parseClientMessage", () => {
  it("geçerli mesajları okur ve bilinmeyen alanları atar", () => {
    expect(msg(create({ game: "okey", rules: { startPoints: 20, showIndicator: true }, players: 4 }))).toMatchObject({ game: "okey", players: 4, rules: { startPoints: 20 } });
    expect(msg({ type: "move", move: { type: "draw", from: "pile" } })).toEqual({ type: "move", move: { type: "draw", from: "pile" } });
    expect(msg(create({ extra: 1 }))).toEqual({
      type: "create",
      game: "king",
      v: PROTOCOL_VERSION,
      name: "Ayşe",
      rules: CLASSIC_RULES,
      botLevel: "medium",
      turnSeconds: 30,
    });
    expect(msg({ type: "join", v: 1, code: "123 456", name: "  Ali  " })).toEqual({ type: "join", v: 1, code: "123456", name: "Ali" });
    const token = "0123456789abcdef0123456789abcdef";
    expect(msg({ type: "resume", v: 1, code: "123456", token })).toEqual({ type: "resume", v: 1, code: "123456", token });
    expect(msg({ type: "playCard", card: "S14", seat: 3 })).toEqual({ type: "playCard", card: "S14" });
    expect(msg({ type: "selectContract", contract: "koz", trump: "H" })).toEqual({ type: "selectContract", contract: "koz", trump: "H" });
    expect(msg({ type: "selectContract", contract: "kupa" })).toEqual({ type: "selectContract", contract: "kupa", trump: null });
    expect(msg({ type: "sit", seat: 2, junk: 1 })).toEqual({ type: "sit", seat: 2 });
    for (const type of ["start", "requestRedeal", "keepHand", "ready", "rematch", "leave"]) {
      expect(msg({ type, junk: "x" })).toEqual({ type });
    }
  });

  it("yanlış sürüm geçerli mesajdır (sunucu 'version' hatası verir)", () => {
    expect(msg(create({ v: 99 }))).toMatchObject({ type: "create", v: 99 });
  });

  it("bozuk mesajları reddeder", () => {
    const bad: unknown[] = [
      null,
      [],
      "x",
      { type: "nope" },
      { type: "sit" },
      { type: "sit", seat: 100 },
      { type: "sit", seat: "1" },
      create({ v: "1" }),
      create({ v: undefined }),
      create({ name: "   " }),
      create({ name: 5 }),
      create({ botLevel: "god" }),
      create({ turnSeconds: 45 }),
      create({ rules: { ...CLASSIC_RULES, direction: "up" } }),
      create({ rules: { ...CLASSIC_RULES, scores: { ...CLASSIC_RULES.scores, rifki: 1e9 } } }),
      create({ rules: null }),
      create({ game: "satranç" }),
      create({ game: "okey", rules: { startPoints: { x: 1 } }, players: 4 }),
      create({ game: "okey", rules: { startPoints: 20 }, players: 7 }),
      { type: "move", move: "discard" },
      { type: "join", v: 1, code: "12345", name: "A" },
      { type: "join", v: 1, code: "abcdef", name: "A" },
      { type: "resume", v: 1, code: "123456", token: "short" },
      { type: "playCard", card: "S15" },
      { type: "playCard", card: "X2" },
      { type: "selectContract", contract: "koz", trump: "Z" },
      { type: "selectContract", contract: "hepsi" },
    ];
    for (const value of bad) expect(msg(value), JSON.stringify(value)).toBeNull();
    expect(parseClientMessage("{bozuk")).toBeNull();
    expect(parseClientMessage(JSON.stringify(create({ name: "x".repeat(MAX_CLIENT_MESSAGE_BYTES) })))).toBeNull();
  });
});

describe("sesli mesaj", () => {
  const voice = (patch: Record<string, unknown> = {}) => ({ type: "voice", audio: "AAAA", mime: "audio/mp4", ms: 1234.4, extra: 1, ...patch });

  it("geçerli sesli mesajı okur, süreyi yuvarlar, fazla alanı atar", () => {
    expect(msg(voice())).toEqual({ type: "voice", audio: "AAAA", mime: "audio/mp4", ms: 1234 });
    expect(msg(voice({ mime: "audio/webm;codecs=opus" }))?.type).toBe("voice");
    expect(msg(voice({ mime: 'audio/ogg; codecs="opus"' }))?.type).toBe("voice");
  });

  it("büyük ses yalnız sesli mesajda kabul edilir, sınırı aşan reddedilir", () => {
    const big = "A".repeat(VOICE_MAX_AUDIO_CHARS);
    expect(msg(voice({ audio: big }))?.type).toBe("voice");
    expect(msg(voice({ audio: big + "AAAA" }))).toBeNull();
    // Büyük mesajda `type` başta değilse ayrıştırılmadan reddedilir.
    expect(parseClientMessage(JSON.stringify({ audio: big, type: "voice", mime: "audio/mp4", ms: 900 }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: "start", pad: "x".repeat(MAX_CLIENT_MESSAGE_BYTES) }))).toBeNull();
  });

  it("bozuk sesli mesajları reddeder", () => {
    const bad = [
      voice({ audio: "" }),
      voice({ audio: "AAA" }),
      voice({ audio: "<script>" }),
      voice({ audio: 12 }),
      voice({ mime: "text/html" }),
      voice({ mime: "audio/mp4;codecs=" + "x".repeat(40) }),
      voice({ ms: 0 }),
      voice({ ms: 60_000 }),
      voice({ ms: Number.NaN }),
      voice({ ms: "5" }),
    ];
    for (const value of bad) expect(msg(value), JSON.stringify(value).slice(0, 80)).toBeNull();
  });

  it("sunucunun sesli mesajını istemci okur", () => {
    const m = { type: "voice", seat: 2, audio: "AAAA", mime: "audio/mp4", ms: 900 };
    expect(parseServerMessage(JSON.stringify(m))).toEqual(m);
    expect(parseServerMessage(JSON.stringify({ type: "voice", seat: 2 }))).toBeNull();
  });
});

describe("tepki", () => {
  it("yalnız listedeki tepki kimliğini kabul eder, fazla alanı atar", () => {
    expect(msg({ type: "react", r: "s-cay", text: "küfür" })).toEqual({ type: "react", r: "s-cay" });
    for (const r of REACTION_IDS) expect(msg({ type: "react", r })?.type).toBe("react");
    for (const r of ["", "serbest yazı", "s-yok", 5, null, "__proto__", "toString"]) expect(msg({ type: "react", r })).toBeNull();
  });

  it("kimlikler tek ve kısa", () => {
    expect(new Set(REACTION_IDS).size).toBe(REACTION_IDS.length);
    for (const r of REACTION_IDS) expect(r).toMatch(/^[spe]-[a-z-]{2,20}$/);
  });

  it("sunucunun tepkisini istemci okur; bilinmeyen kimlik yok sayılır", () => {
    const m = { type: "react", seat: 1, r: "e-gul" };
    expect(parseServerMessage(JSON.stringify(m))).toEqual(m);
    expect(parseServerMessage(JSON.stringify({ type: "react", seat: 1, r: "yeni-tepki" }))).toBeNull();
  });
});

describe("sanitizeRules", () => {
  it("her masa ayarının açık ve kapalı hâli geçer", () => {
    const flags = Object.entries(CLASSIC_RULES).filter(([, v]) => typeof v === "boolean").map(([k]) => k);
    expect(flags.length).toBeGreaterThanOrEqual(9);
    for (const flag of flags) {
      for (const value of [true, false]) {
        const rules = { ...CLASSIC_RULES, [flag]: value } as TableRules;
        expect(sanitizeRules(rules), flag).toEqual(rules);
      }
    }
    const variants: Partial<TableRules>[] = [
      { direction: "cw" },
      { selectionMode: "naturel" },
      { firstSelector: "random" },
      { firstSelector: "manual" },
      { overtakeScope: "anyTrump" },
      { kingEndsGame: 11 },
      { maxPerPenalty: 3, firstHandsPenaltyOnly: 0 },
    ];
    for (const v of variants) expect(sanitizeRules({ ...CLASSIC_RULES, ...v })).toEqual({ ...CLASSIC_RULES, ...v });
  });

  it("bilinmeyen alanları atar", () => {
    const rules = sanitizeRules({ ...CLASSIC_RULES, evil: "x", scores: { ...CLASSIC_RULES.scores, extra: 1 } });
    expect(rules).toEqual(CLASSIC_RULES);
  });
});

describe("cleanName ve normalizeCode", () => {
  it("adı temizler", () => {
    expect(cleanName("  Zeynep   Nur ")).toBe("Zeynep Nur");
    expect(cleanName("a\u0000b​c\nd")).toBe("abcd");
    expect(cleanName("Çağlayan Öztürkoğlu Uzunisim")).toBe("Çağlayan Öztürko");
    expect(cleanName("👩‍👩‍👧 Aile")).not.toBeNull();
    expect(cleanName("")).toBeNull();
    expect(cleanName("​")).toBeNull();
    expect(cleanName(42)).toBeNull();
  });

  it("oda kodunu okur", () => {
    expect(normalizeCode("123456")).toBe("123456");
    expect(normalizeCode(" 123-456 ")).toBe("123456");
    expect(normalizeCode("1234567")).toBeNull();
    expect(normalizeCode("12345a")).toBeNull();
    expect(normalizeCode(123456)).toBeNull();
  });
});

describe("parseServerMessage", () => {
  it("bilinen mesajları geçirir, bozukları atar", () => {
    const token = "0123456789abcdef0123456789abcdef";
    expect(parseServerMessage(JSON.stringify({ type: "welcome", code: "123456", seat: 2, token }))).toMatchObject({ seat: 2 });
    expect(parseServerMessage(JSON.stringify({ type: "error", code: "full" }))).toEqual({ type: "error", code: "full" });
    expect(parseServerMessage(JSON.stringify({ type: "welcome", code: "123456", seat: 100, token }))).toBeNull();
    expect(parseServerMessage(JSON.stringify({ type: "game", view: {}, events: [] }))).toBeNull();
    expect(parseServerMessage(JSON.stringify({ type: "hack" }))).toBeNull();
    expect(parseServerMessage("{")).toBeNull();
    expect(parseServerMessage(new ArrayBuffer(2))).toBeNull();
  });
});

describe("güç puanı mesajları", () => {
  const secret = "ab".repeat(16);
  it("cihaz anahtarı yalnız doğru biçimdeyse okunur", () => {
    expect(msg(create({ player: secret }))).toMatchObject({ player: secret });
    expect(msg(create({ player: "kısa" }))).not.toHaveProperty("player");
    expect(msg({ type: "join", v: PROTOCOL_VERSION, code: "123456", name: "A", player: secret })).toMatchObject({ player: secret });
  });
  it("taşıma kodu", () => {
    expect(msg({ type: "claim", code: "1234 5678" })).toEqual({ type: "claim", code: "12345678" });
    expect(msg({ type: "claim", code: "1234" })).toBeNull();
    expect(msg({ type: "carry", secret: "x" })).toBeNull();
  });
  it("puanlar: bilinmeyen oyun atılır, bozuk mesaj okunmaz", () => {
    const read = (ratings: unknown) => parseServerMessage(JSON.stringify({ type: "ratings", ratings }));
    const king = { points: 1100, matches: 3, title: 1 };
    expect(read({ total: 100, title: 0, games: { king, yok: king } })).toEqual({ type: "ratings", ratings: { total: 100, title: 0, games: { king } } });
    expect(read({ total: "çok", title: 0, games: {} })).toBeNull();
    expect(read({ total: 1, title: 7, games: {} })).toBeNull();
  });
});
