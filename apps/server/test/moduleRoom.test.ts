import { GAME_MODULES, MODULE_IDS, defaultRules, isWord, multiValue, type BaseView, type Rules } from "@king/games";
import { GAME_KINDS, PROTOCOL_VERSION, parseClientMessage, type GameClientMessage, type ModuleGameKind } from "@king/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inlineDecider, moduleOf } from "../src/bots.js";
import { RoomManager } from "../src/rooms.js";
import { FakeConn } from "./helpers.js";

let seed = 0;
beforeEach(() => {
  vi.useFakeTimers();
  seed = 1;
});
afterEach(() => vi.useRealTimers());

/** Tekrarlanabilir [0, 1). */
const random = () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;

function setup() {
  let n = 0;
  const manager = new RoomManager({
    decide: inlineDecider,
    random,
    token: () => (++n).toString(16).padStart(32, "0"),
    timing: { botMinMs: 5, botMaxMs: 10, trickHoldMs: 20, graceMs: 100, readyMs: 1000, idleMs: 60_000 },
  });
  const send = (conn: FakeConn, message: GameClientMessage) => {
    const parsed = parseClientMessage(JSON.stringify(message));
    if (parsed === null) throw new Error(`Geçersiz: ${JSON.stringify(message)}`);
    manager.message(conn, parsed as GameClientMessage);
  };
  return { manager, send };
}

const create = (game: ModuleGameKind, patch: object = {}): GameClientMessage => {
  const module = moduleOf(game);
  return { type: "create", v: PROTOCOL_VERSION, game, name: "Ali", rules: defaultRules<Rules>(module.fields), players: module.seats[0]!, botLevel: "easy", turnSeconds: 30, ...patch } as GameClientMessage;
};
const tableOf = (conn: FakeConn) => conn.last("table")!;
const viewOf = (conn: FakeConn) => tableOf(conn).view as unknown as BaseView;

describe("çoklu seçim ayarları", () => {
  // Çok kategori seçilince değer uzar: sunucu "Sunucu isteği anlamadı" deyip odayı açmıyordu (25.12.2026).
  const fields = MODULE_IDS.flatMap((game) => moduleOf(game).fields.flatMap((f) => (f.kind === "multi" ? [{ game, key: f.key, options: f.options }] : [])));
  it.each(fields)("$game / $key: kaç seçenek seçilirse seçilsin oda kurulur", ({ game, key, options }) => {
    for (let n = 1; n < options.length; n++) {
      for (const picked of [options.slice(0, n), options.slice(-n)]) {
        const { manager, send } = setup();
        const ali = new FakeConn();
        const rules = { ...defaultRules<Rules>(moduleOf(game).fields), [key]: multiValue(options, picked) };
        send(ali, create(game, { rules }));
        expect(ali.last("error")).toBeUndefined();
        expect(ali.last("welcome")).toBeDefined();
        manager.message(ali, { type: "leave" });
      }
    }
  });
  it("en az iki çoklu seçim ayarı denendi", () => expect(fields.length).toBeGreaterThanOrEqual(2));
});

/** Sıra bu bağlantıdaysa yapay zekânın kararını oyuncu gibi gönderir. */
function act(send: (conn: FakeConn, m: GameClientMessage) => void, game: ModuleGameKind, conn: FakeConn): boolean {
  const table = tableOf(conn);
  const view = viewOf(conn);
  if (!table.pending.includes(view.me)) return false;
  if (table.wait === "ready") send(conn, { type: "ready" });
  else send(conn, { type: "move", move: moduleOf(game).decide(view as never, "medium", random) as Record<string, unknown> });
  return true;
}

/** Karışık harflerden kurulan bir sözlük kelimesi. */
function answerFor(letters: string): string {
  const tries = (rest: string, done: string): string | null => {
    if (rest === "") return isWord(done) ? done : null;
    for (let i = 0; i < rest.length; i++) {
      const found = tries(rest.slice(0, i) + rest.slice(i + 1), done + rest[i]);
      if (found) return found;
    }
    return null;
  };
  return tries(letters, "")!;
}

describe("modül odası", () => {
  it("protokoldeki oyunlar ile modüller aynı", () => {
    expect(GAME_KINDS.filter((g) => g !== "king").sort()).toEqual([...MODULE_IDS].sort());
    for (const id of MODULE_IDS) expect(GAME_MODULES[id].id).toBe(id);
  });

  it.each(MODULE_IDS)("%s: iki insan + botlar iki el oynar, kopan oyuncunun yerine oynanır", async (game) => {
    const { manager, send } = setup();
    const ali = new FakeConn();
    const banu = new FakeConn();
    send(ali, create(game));
    const { code } = ali.last("welcome")!;
    send(banu, { type: "join", v: PROTOCOL_VERSION, code, name: "Banu" });
    expect(ali.last("room")!.room).toMatchObject({ game, phase: "lobby", seats: { length: moduleOf(game).seats[0] } });
    send(ali, { type: "start" });
    expect(viewOf(ali).me).toBe(0);
    expect(viewOf(banu).me).toBe(1);
    // Sırası olmayanın hamlesi ve bozuk hamle reddedilir.
    send(ali, { type: "move", move: { type: "yok" } });
    expect(ali.last("error")!.code).toBe("badMessage");

    let dropped = false;
    let back: FakeConn | null = null;
    for (let i = 0; i < 4000 && viewOf(ali).round < 2 && viewOf(ali).phase !== "over"; i++) {
      const moved = act(send, game, ali) || (!dropped && act(send, game, banu)) || (back !== null && act(send, game, back));
      if (!moved) await vi.advanceTimersByTimeAsync(10);
      if (i === 10) {
        dropped = true;
        manager.disconnect(banu);
      }
      if (i === 60) {
        back = new FakeConn();
        send(back, { type: "resume", v: PROTOCOL_VERSION, code, token: banu.last("welcome")!.token });
        expect(back.last("table")).toBeDefined();
      }
    }
    expect(viewOf(ali).round >= 2 || viewOf(ali).phase === "over").toBe(true);
    expect(ali.messages.filter((m) => m.type === "error")).toHaveLength(1);
    manager.closeAll();
  });

  it("lobide boş koltuğa geçilir: jeton aynı kalır, kurucu yeni koltuğuyla başlatır", async () => {
    const { manager, send } = setup();
    const ali = new FakeConn();
    const banu = new FakeConn();
    send(ali, create("yuzBir"));
    const { code, token } = ali.last("welcome")!;
    send(banu, { type: "join", v: PROTOCOL_VERSION, code, name: "Banu" });
    expect(banu.last("welcome")!.seat).toBe(1);
    // Banu karşıya, Ali'nin eşi olur; kurucu Ali de bir yana geçer.
    send(banu, { type: "sit", seat: 2 });
    expect(banu.last("welcome")!.seat).toBe(2);
    expect(ali.room!.seats.map((s) => s.kind)).toEqual(["human", "empty", "human", "empty"]);
    send(ali, { type: "sit", seat: 3 });
    expect(ali.last("welcome")).toMatchObject({ seat: 3, token });
    expect(ali.room!.host).toBe(3);
    // Dolu koltuğa geçilmez.
    send(banu, { type: "sit", seat: 3 });
    expect(banu.last("error")!.code).toBe("notAllowed");
    send(ali, { type: "start" });
    expect(viewOf(ali).me).toBe(3);
    expect(viewOf(banu).me).toBe(2);
    expect(ali.room!.seats.map((s) => s.kind)).toEqual(["bot", "bot", "human", "human"]);
    // Oyun başladıktan sonra koltuk değişmez; kopan oyuncu jetonuyla yeni koltuğuna döner.
    send(banu, { type: "sit", seat: 0 });
    expect(banu.last("error")!.code).toBe("notAllowed");
    manager.disconnect(ali);
    const back = new FakeConn();
    send(back, { type: "resume", v: PROTOCOL_VERSION, code, token });
    expect(back.last("welcome")!.seat).toBe(3);
    expect(viewOf(back).me).toBe(3);
    manager.closeAll();
  });

  it("sesli mesaj odadaki öbür insanlara gider, gönderene ve botlara gitmez; hız sınırı var", () => {
    const { manager, send } = setup();
    const ali = new FakeConn();
    const banu = new FakeConn();
    const outsider = new FakeConn();
    send(ali, create("okey"));
    const { code } = ali.last("welcome")!;
    send(banu, { type: "join", v: PROTOCOL_VERSION, code, name: "Banu" });
    send(outsider, create("okey"));
    const voice = { type: "voice", audio: "AAAA", mime: "audio/mp4", ms: 1500 } as const;
    // Lobide de konuşulur.
    send(ali, voice);
    expect(banu.last("voice")).toEqual({ type: "voice", seat: 0, audio: "AAAA", mime: "audio/mp4", ms: 1500 });
    expect(ali.last("voice")).toBeUndefined();
    expect(outsider.last("voice")).toBeUndefined();
    // Çok sık gönderilen iletilmez.
    send(ali, { ...voice, audio: "BBBB" });
    expect(ali.last("error")!.code).toBe("voiceLimited");
    expect(banu.last("voice")!.audio).toBe("AAAA");
    vi.advanceTimersByTime(2_000);
    send(ali, { ...voice, audio: "CCCC" });
    expect(banu.last("voice")!.audio).toBe("CCCC");
    // Dakikada en çok 15.
    for (let i = 0; i < 20; i++) {
      vi.advanceTimersByTime(1_600);
      send(banu, voice);
    }
    expect(ali.messages.filter((m) => m.type === "voice")).toHaveLength(15);
    // Oyun sırasında da çalışır; odada olmayan bağlantı gönderemez.
    send(ali, { type: "start" });
    vi.advanceTimersByTime(61_000);
    send(banu, { ...voice, audio: "DDDD" });
    expect(ali.last("voice")!.audio).toBe("DDDD");
    const stranger = new FakeConn();
    send(stranger, voice);
    expect(stranger.last("error")!.code).toBe("notInRoom");
    manager.closeAll();
  });

  it("tepki odadaki öbür insanlara gider; çok sık gönderilen sessizce düşer", () => {
    const { manager, send } = setup();
    const ali = new FakeConn();
    const banu = new FakeConn();
    send(ali, create("okey"));
    const { code } = ali.last("welcome")!;
    send(banu, { type: "join", v: PROTOCOL_VERSION, code, name: "Banu" });
    send(ali, { type: "start" });
    send(ali, { type: "react", r: "s-cay" });
    expect(banu.last("react")).toEqual({ type: "react", seat: 0, r: "s-cay" });
    expect(ali.last("react")).toBeUndefined();
    // Bir saniye dolmadan ikincisi iletilmez, hata da gelmez.
    send(ali, { type: "react", r: "e-gul" });
    expect(banu.last("react")!.r).toBe("s-cay");
    expect(ali.last("error")).toBeUndefined();
    vi.advanceTimersByTime(1_100);
    send(ali, { type: "react", r: "e-gul" });
    expect(banu.last("react")!.r).toBe("e-gul");
    // Dakikada en çok 20.
    for (let i = 0; i < 30; i++) {
      vi.advanceTimersByTime(1_100);
      send(banu, { type: "react", r: "p-bir-el" });
    }
    expect(ali.messages.filter((m) => m.type === "react")).toHaveLength(20);
    manager.closeAll();
  });

  it("geçersiz kural ya da kişi sayısıyla oda kurulmaz; süresi dolanın yerine oynanır", async () => {
    const { manager, send } = setup();
    const ali = new FakeConn();
    send(ali, create("okey", { rules: { startPoints: 7 } }));
    expect(ali.last("error")!.code).toBe("badMessage");
    send(ali, create("okey", { players: 2 }));
    expect(ali.last("error")!.code).toBe("badMessage");
    expect(manager.roomCount).toBe(0);
    send(ali, create("okey", { turnSeconds: 15 }));
    send(ali, { type: "start" });
    for (let i = 0; i < 400 && !(tableOf(ali).pending.includes(0) && tableOf(ali).wait === "turn"); i++) await vi.advanceTimersByTimeAsync(10);
    expect(tableOf(ali).timerMs).toBeGreaterThan(14_000);
    const before = viewOf(ali).events.at(-1)!.id;
    await vi.advanceTimersByTimeAsync(15_100);
    expect(viewOf(ali).events.at(-1)!.id).toBeGreaterThan(before);
    manager.closeAll();
  });

  it("gerçek zamanlı oyun (Kelime Yarışı): süreyi sunucu tutar, cevap ağdan gitmez, kimse yokken saat durur", async () => {
    type Race = { stage: string; clock: number; question: number; answers: unknown; wrong: unknown; found: (number | null)[]; word: string | null };
    const race = (conn: FakeConn) => viewOf(conn) as unknown as Race;
    const { manager, send } = setup();
    const ali = new FakeConn();
    const banu = new FakeConn();
    send(ali, create("kelimeYarisi", { players: 2 }));
    const { code, token } = ali.last("welcome")!;
    send(banu, { type: "join", v: PROTOCOL_VERSION, code, name: "Banu" });
    send(ali, { type: "start" });
    expect(tableOf(ali).pending).toEqual([0, 1]);
    expect(race(ali).answers).toBeNull();

    // Yanlış deneme yalnız deneyene görünür.
    await vi.advanceTimersByTimeAsync(4_000);
    const letters = (viewOf(ali) as unknown as { letters: string }).letters;
    send(banu, { type: "move", move: { type: "guess", word: letters } });
    expect(race(banu).wrong).toMatchObject({ word: letters });
    expect(race(ali).wrong).toBeNull();

    // Doğru cevabın süresi sunucunun saatidir; bulunan kelime kelime kapanana kadar başkasına gitmez.
    const word = answerFor(letters);
    send(banu, { type: "move", move: { type: "guess", word } });
    expect(race(ali).found[1]).toBe(4_000);
    expect(JSON.stringify(race(ali))).not.toContain(`"${word}"`);
    expect(race(banu)).toMatchObject({ found: [null, 4_000], word });

    // İkisi de koparsa saat durur; dönünce kaldığı yerden sürer.
    manager.disconnect(ali);
    manager.disconnect(banu);
    await vi.advanceTimersByTimeAsync(30_000);
    const back = new FakeConn();
    send(back, { type: "resume", v: PROTOCOL_VERSION, code, token });
    expect(race(back)).toMatchObject({ question: 0, stage: "solve" });
    expect(race(back).clock).toBeLessThan(4_200);
    // İlk bulandan 30 saniye sonra kelime kapanır; o arada harfler 10 saniyede bir açılmayı sürdürür.
    const opened = () => (viewOf(back) as unknown as { hint: (string | null)[] }).hint.filter((h) => h !== null).length;
    const before = opened();
    await vi.advanceTimersByTimeAsync(10_000);
    expect([before, opened()]).toEqual([0, 1]);
    await vi.advanceTimersByTimeAsync(19_000);
    expect(race(back).stage).toBe("solve");
    await vi.advanceTimersByTimeAsync(1_500);
    expect(race(back)).toMatchObject({ stage: "reveal" });
    expect(race(back).answers).toContain(word);
    manager.closeAll();
  });
});

describe("bir maç daha", () => {
  /** `n` insanlı masa; ilk oyuncu pes edene ya da oyun bitene dek oynanır. */
  async function finished(game: ModuleGameKind, n: number, patch: object = {}) {
    const { send } = setup();
    const conns = Array.from({ length: n }, () => new FakeConn());
    send(conns[0]!, create(game, patch));
    const { code } = conns[0]!.last("welcome")!;
    for (const [i, conn] of conns.entries()) if (i > 0) send(conn, { type: "join", v: PROTOCOL_VERSION, code, name: `Oyuncu ${i}` });
    send(conns[0]!, { type: "start" });
    for (let i = 0; i < 5000 && roomOf(conns[0]!).phase !== "over"; i++) {
      if (game === "satranc") send(conns[tableOf(conns[0]!).pending[0]!]!, { type: "move", move: { type: "resign" } });
      else for (const conn of conns) act(send, game, conn);
      await vi.advanceTimersByTimeAsync(30);
    }
    expect(roomOf(conns[0]!).phase).toBe("over");
    return { send, conns };
  }
  const roomOf = (conn: FakeConn) => conn.last("room")!.room;

  it("iki kişi: kurucu da isteyince öbürünün onayı beklenir; ikisi kabul edince kısa duyurudan sonra başlar", async () => {
    const { send, conns } = await finished("satranc", 2);
    const [ali, banu] = conns as [FakeConn, FakeConn];
    expect(roomOf(ali)).toMatchObject({ matches: 1, rematchAsks: [], rematchMs: null });
    send(ali, { type: "rematch" });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(roomOf(banu)).toMatchObject({ phase: "over", rematchAsks: [0], rematchMs: null });
    send(banu, { type: "rematch" });
    expect(roomOf(ali)).toMatchObject({ phase: "over", rematchAsks: [0, 1], rematchMs: 2200 });
    await vi.advanceTimersByTimeAsync(2200);
    expect(roomOf(ali)).toMatchObject({ phase: "playing", rematchAsks: [], rematchMs: null });
    expect(viewOf(banu)).toMatchObject({ phase: "play", scores: [0, 0] });
  });

  it("isteyen masadan kalkarsa istek düşer; kalan, yerine yapay zekâyla hemen oynar", async () => {
    const { send, conns } = await finished("satranc", 2);
    const [ali, banu] = conns as [FakeConn, FakeConn];
    send(ali, { type: "rematch" });
    send(banu, { type: "rematch" });
    send(ali, { type: "leave" });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(roomOf(banu)).toMatchObject({ phase: "over", rematchAsks: [1], rematchMs: null });
    expect(roomOf(banu).seats[0]).toMatchObject({ kind: "human", left: true });
    send(banu, { type: "rematch" });
    expect(roomOf(banu)).toMatchObject({ phase: "playing" });
    expect(roomOf(banu).seats[0]!.kind).toBe("bot");
  });

  it("üç kişi: ikisi kabul edince üçüncü 20 sn beklenir; katılmazsa yerine yapay zekâ oynar, dönebilir", async () => {
    const { send, conns } = await finished("kelimeYarisi", 3, { players: 3, rules: { ...defaultRules<Rules>(moduleOf("kelimeYarisi").fields), words: 5 } });
    const [ali, banu, cem] = conns as [FakeConn, FakeConn, FakeConn];
    send(ali, { type: "rematch" });
    expect(roomOf(cem).rematchMs).toBeNull();
    send(banu, { type: "rematch" });
    expect(roomOf(cem)).toMatchObject({ phase: "over", rematchMs: 20_000 });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(roomOf(cem)).toMatchObject({ phase: "playing" });
    expect(roomOf(cem).seats[2]).toMatchObject({ kind: "human", away: true, connected: true });
    send(cem, { type: "back" });
    expect(roomOf(cem).seats[2]).toMatchObject({ away: false });
  });

  it("açık oda: çıkan, yeni maçta koltuğuyla birlikte gider; kalanlar yan yana oturur, seri korunur", async () => {
    const { send, conns } = await finished("kelimeYarisi", 3, { rules: { ...defaultRules<Rules>(moduleOf("kelimeYarisi").fields), words: 5 } });
    const [ali, banu, cem] = conns as [FakeConn, FakeConn, FakeConn];
    const wins = roomOf(cem).series![2]!;
    send(ali, { type: "leave" });
    for (const conn of [banu, cem]) send(conn, { type: "rematch" });
    await vi.advanceTimersByTimeAsync(2200);
    expect(roomOf(cem)).toMatchObject({ phase: "playing", host: 0, seats: [{ name: "Oyuncu 1" }, { name: "Oyuncu 2" }] });
    expect(roomOf(cem).series![1]).toBe(wins);
    expect(cem.last("welcome")!.seat).toBe(1);
    expect(viewOf(cem)).toMatchObject({ me: 1, players: 2 });
    // Koltuğu değişen oyuncunun hamlesi doğru koltuğa yazılır.
    send(cem, { type: "move", move: { type: "giveUp" } });
    expect((viewOf(cem) as unknown as { passed: number[] }).passed).toEqual([1]);
  });

  it("üç kişi: üçüncü de kabul edince beklemeden başlar", async () => {
    const { send, conns } = await finished("kelimeYarisi", 3, { players: 3, rules: { ...defaultRules<Rules>(moduleOf("kelimeYarisi").fields), words: 5 } });
    for (const conn of conns) send(conn, { type: "rematch" });
    expect(roomOf(conns[2]!).rematchMs).toBe(2200);
    await vi.advanceTimersByTimeAsync(2200);
    expect(roomOf(conns[2]!).seats.every((x) => x.kind === "human" && !x.away)).toBe(true);
    expect(roomOf(conns[2]!).phase).toBe("playing");
  });
});

describe("açık oda (Kelime Yarışı)", () => {
  type Race = { stage: string; question: number; letters: string; found: (number | null)[]; passed: number[] };
  const race = (conn: FakeConn) => viewOf(conn) as unknown as Race;
  const roomOf = (conn: FakeConn) => conn.last("room")!.room;
  const key = (letters: string) => [...letters].sort().join("");
  function crowd(n: number, patch: object = {}, seen: (i: number) => string[] = () => []) {
    const { manager, send } = setup();
    const conns = Array.from({ length: n }, () => new FakeConn());
    send(conns[0]!, create("kelimeYarisi", { seen: seen(0), ...patch }));
    const { code } = conns[0]!.last("welcome")!;
    const join = (conn: FakeConn, name: string, list: string[] = []) => send(conn, { type: "join", v: PROTOCOL_VERSION, code, name, seen: list });
    conns.forEach((conn, i) => i > 0 && join(conn, `Oyuncu ${i}`, seen(i)));
    return { manager, send, conns, join, code };
  }

  it("boş koltuk yok, gelen eklenir; 100 kişi oturur, 101. giremez, herkes aynı harflerle yarışır", async () => {
    const { manager, send, conns, join } = crowd(1);
    expect(roomOf(conns[0]!).seats).toHaveLength(1);
    for (let i = 1; i < 100; i++) {
      conns.push(new FakeConn());
      join(conns[i]!, `Oyuncu ${i}`);
    }
    const late = new FakeConn();
    join(late, "Geç");
    expect(late.last("error")!.code).toBe("full");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(roomOf(conns[0]!).seats).toHaveLength(100);
    send(conns[0]!, { type: "start" });
    expect(new Set(conns.map((c) => race(c).letters)).size).toBe(1);
    expect(viewOf(conns[99]!)).toMatchObject({ me: 99, players: 100 });

    // Kalabalıkta bulan hemen görür, öbürleri toplu görür; aşama değişince herkes hemen görür.
    const tables = () => conns[5]!.messages.filter((m) => m.type === "table").length;
    const before = tables();
    const word = answerFor(race(conns[0]!).letters);
    for (const conn of conns.slice(0, 50)) if (conn !== conns[5]) send(conn, { type: "move", move: { type: "guess", word } });
    expect(race(conns[7]!).found[7]).toBe(0);
    expect(tables()).toBe(before);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(tables()).toBe(before + 1);
    for (const conn of conns) send(conn, { type: "move", move: { type: "giveUp" } });
    expect(conns.every((c) => race(c).stage === "reveal")).toBe(true);
    manager.closeAll();
  });

  it("lobiden çıkanın yeri boşalır; başlayınca kalanlar yan yana gelir, eski koltuğun zamanlayıcısı kimseyi atmaz", async () => {
    const { manager, send, conns } = crowd(4);
    const [ali, banu, cem, deniz] = conns as [FakeConn, FakeConn, FakeConn, FakeConn];
    send(banu, { type: "leave" });
    manager.disconnect(cem);
    send(ali, { type: "start" });
    expect(deniz.last("welcome")!.seat).toBe(2);
    expect(roomOf(ali).seats).toMatchObject([{ name: "Ali" }, { name: "Oyuncu 2", away: true }, { name: "Oyuncu 3", away: false }]);
    await vi.advanceTimersByTimeAsync(1);
    // Bağlı olmayanın yerine yapay zekâ yarışmaz, pas geçilir.
    expect(race(ali).passed).toEqual([1]);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(roomOf(ali).seats).toMatchObject([{ name: "Ali" }, { name: "Oyuncu 2", left: true }, { name: "Oyuncu 3", away: false }]);
    manager.closeAll();
  });

  it("tek başına başlatan bir yapay zekâyla yarışır", () => {
    const { manager, send, conns } = crowd(1);
    send(conns[0]!, { type: "start" });
    expect(roomOf(conns[0]!).seats.map((x) => x.kind)).toEqual(["human", "bot"]);
    manager.closeAll();
  });

  it("oyuncuların yakında gördüğü ve odada sorulan kelimeler sorulmaz", async () => {
    // Aynı tohumda ilk sorulacak kelimeyi ikinci oyuncu daha önce görmüş olsun.
    const words = { ...defaultRules<Rules>(moduleOf("kelimeYarisi").fields), words: 5 };
    const probe = crowd(2, { rules: words });
    probe.send(probe.conns[0]!, { type: "start" });
    const first = key(race(probe.conns[0]!).letters);
    probe.manager.closeAll();
    seed = 1;
    const again = crowd(2, { rules: words }, (i) => (i === 1 ? [first] : []));
    again.send(again.conns[0]!, { type: "start" });
    const asked: string[] = [];
    for (let game = 0; game < 4; game++) {
      while (roomOf(again.conns[0]!).phase !== "over") {
        const id = key(race(again.conns[0]!).letters);
        if (asked.at(-1) !== id) asked.push(id);
        for (const conn of again.conns) act(again.send, "kelimeYarisi", conn);
        await vi.advanceTimersByTimeAsync(5);
      }
      for (const conn of again.conns) again.send(conn, { type: "rematch" });
      await vi.advanceTimersByTimeAsync(2200);
    }
    expect(asked).toHaveLength(20);
    expect(new Set([first, ...asked]).size).toBe(21);
    again.manager.closeAll();
  });
});
