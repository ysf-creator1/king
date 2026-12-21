import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { CLASSIC_RULES, expectedTotal } from "@king/engine";
import { PROTOCOL_VERSION, parseServerMessage, type ClientMessage, type ServerMessage } from "@king/protocol";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { inlineDecider } from "../src/bots.js";
import { createWorkerPool } from "../src/botPool.js";
import { startServer, type KingServer } from "../src/server.js";
import { simpleMove, type GameMessage } from "./helpers.js";

/** Gerçek soketle konuşan test istemcisi; isterse beklenen kararlarını kendisi verir. */
class Client {
  readonly messages: ServerMessage[] = [];
  ws!: WebSocket;
  auto = false;
  private waiters: (() => void)[] = [];

  constructor(private readonly url: string, private readonly origin?: string) {}

  async open(): Promise<this> {
    this.ws = new WebSocket(this.url, this.origin ? { origin: this.origin } : {});
    this.ws.on("message", (data) => {
      const message = parseServerMessage(data.toString());
      if (!message) throw new Error(`Okunamayan mesaj: ${data.toString()}`);
      this.messages.push(message);
      if (this.auto && message.type === "game") this.act(message);
      for (const w of this.waiters.splice(0)) w();
    });
    await new Promise<void>((resolve, reject) => {
      this.ws.once("open", () => resolve());
      this.ws.once("error", reject);
    });
    return this;
  }

  send(message: ClientMessage | string): void {
    this.ws.send(typeof message === "string" ? message : JSON.stringify(message));
  }

  last<T extends ServerMessage["type"]>(type: T): Extract<ServerMessage, { type: T }> | undefined {
    return this.messages.findLast((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
  }

  /** Koşul sağlanana dek bekler. */
  async until(check: () => boolean, ms = 20_000): Promise<void> {
    const end = Date.now() + ms;
    while (!check()) {
      if (Date.now() > end) {
        const errors = this.messages.filter((m) => m.type === "error").map((m) => (m as { code: string }).code);
        throw new Error(`Süre doldu; hatalar: ${errors.join(",")}; son: ${JSON.stringify(((g) => g && { phase: g.view.phase, hand: g.view.handIndex, turn: g.view.turn, sel: g.view.selector, pending: g.pending, wait: g.wait, timer: g.timerMs })(this.last("game")))} oda: ${JSON.stringify(this.last("room")?.room.seats)}`);
      }
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
        setTimeout(resolve, 50);
      });
    }
  }

  private lastActed = "";

  /** Beklenen karar bendeyse yasal rastgele bir hamle; aynı ana iki kez yanıt vermez. */
  private act(game: GameMessage): void {
    const v = game.view;
    const key = [v.handIndex, v.phase, v.trickHistory.length, v.currentTrick.plays.length, game.wait, v.hand.length].join("|");
    if (key === this.lastActed) return;
    const move = simpleMove(game, (n) => Math.floor(Math.random() * n));
    if (!move) return;
    this.lastActed = key;
    this.send(move);
  }

  /** Bağlantıyı aniden keser (ağ kopması gibi). */
  drop(): Promise<void> {
    return new Promise((resolve) => {
      this.ws.once("close", () => resolve());
      this.ws.terminate();
    });
  }
}

let server: KingServer | null = null;
const clients: Client[] = [];

async function start(options: { origins?: string[]; graceMs?: number; strictRate?: boolean } = {}): Promise<string> {
  server = await startServer({
    // Test istemcileri gecikmesiz oynar; hız sınırı yalnız kendi testinde varsayılan değerde.
    ...(options.strictRate ? {} : { rateLimit: { burst: 1000, perSecond: 1000 } }),
    port: 0,
    host: "127.0.0.1",
    decide: inlineDecider,
    allowedOrigins: options.origins ?? [],
    timing: { botMinMs: 0, botMaxMs: 2, trickHoldMs: 0, graceMs: options.graceMs ?? 300, readyMs: 2_000 },
  });
  return `ws://127.0.0.1:${server.port}/ws`;
}

async function client(url: string, origin?: string): Promise<Client> {
  const c = await new Client(url, origin).open();
  clients.push(c);
  return c;
}

afterEach(async () => {
  for (const c of clients.splice(0)) c.ws.terminate();
  await server?.close();
  server = null;
});

describe("sunucu", () => {
  it("/status oda sayılarını verir", async () => {
    const url = await start();
    const read = async () => (await fetch(url.replace("ws://", "http://").replace("/ws", "/status"))).json();
    expect(await read()).toEqual({ rooms: 0, playing: 0, connections: 0 });
    const ali = await client(url);
    ali.send({ type: "create", game: "king", v: PROTOCOL_VERSION, name: "Ali", rules: CLASSIC_RULES, botLevel: "easy", turnSeconds: 0 });
    await ali.until(() => ali.last("welcome") !== undefined);
    expect(await read()).toEqual({ rooms: 1, playing: 0, connections: 1 });
    ali.send({ type: "start" });
    await ali.until(() => ali.last("room")?.room.phase === "playing");
    expect(await read()).toMatchObject({ rooms: 1, playing: 1 });
  });

  it("/health yanıt verir", async () => {
    const url = await start();
    const res = await fetch(url.replace("ws://", "http://").replace("/ws", "/health"));
    expect(await res.text()).toBe("ok");
  });

  it("dört cihazla tam parti; bağlantısı kopan oyuncu dönünce oyun sürer (M7 kabul ölçütü)", async () => {
    const url = await start();
    const host = await client(url);
    host.send({ type: "create", game: "king", v: PROTOCOL_VERSION, name: "Kurucu", rules: CLASSIC_RULES, botLevel: "easy", turnSeconds: 0 });
    await host.until(() => host.last("welcome") !== undefined);
    const code = host.last("welcome")!.code;
    expect(code).toMatch(/^\d{6}$/);

    const players = [host];
    for (const name of ["Bir", "İki", "Üç"]) {
      const c = await client(url);
      c.send({ type: "join", v: PROTOCOL_VERSION, code, name });
      await c.until(() => c.last("welcome") !== undefined);
      players.push(c);
    }
    expect(players.map((p) => p.last("welcome")!.seat)).toEqual([0, 1, 2, 3]);
    for (const p of players) p.auto = true;
    host.send({ type: "start" });

    // 3. el sürerken 2. koltuk kısa süre kopar ve döner (bekleme süresi içinde).
    const second = players[2]!;
    await host.until(() => (host.last("game")?.view.handIndex ?? 0) >= 2);
    const token = second.last("welcome")!.token;
    await second.drop();
    const back = await client(url);
    back.auto = true;
    back.send({ type: "resume", v: PROTOCOL_VERSION, code, token });
    await back.until(() => back.last("game") !== undefined);
    expect(back.last("welcome")).toMatchObject({ seat: 2, token });
    players[2] = back;

    // 6. elde 3. koltuk uzun süre kopar: yerine yapay zekâ oynar, sonra döner.
    const third = players[3]!;
    await host.until(() => (host.last("game")?.view.handIndex ?? 0) >= 5);
    const token3 = third.last("welcome")!.token;
    await third.drop();
    await host.until(() => {
      const seat = host.last("room")?.room.seats[3];
      return seat?.kind === "human" && seat.away;
    });
    const handWhenAway = host.last("game")!.view.handIndex;
    await host.until(() => host.last("game")!.view.handIndex > handWhenAway);
    const back3 = await client(url);
    back3.auto = true;
    back3.send({ type: "resume", v: PROTOCOL_VERSION, code, token: token3 });
    await back3.until(() => back3.last("game") !== undefined);
    await host.until(() => {
      const seat = host.last("room")!.room.seats[3];
      return seat.kind === "human" && seat.connected && !seat.away;
    });
    players[3] = back3;

    for (const p of players) await p.until(() => p.last("game")?.view.phase === "gameOver", 30_000);
    const views = players.map((p) => p.last("game")!.view);
    expect(new Set(views.map((v) => JSON.stringify(v.totals))).size).toBe(1);
    const final = views[0]!;
    expect(final.history.length).toBe(final.totalHands);
    expect(final.totals.reduce((a, b) => a + b, 0)).toBe(expectedTotal(final.rules, final.history));
    expect(host.last("room")!.room.phase).toBe("over");
    for (const p of players) expect(p.messages.filter((m) => m.type === "error")).toEqual([]);
  });

  it("kötü mesajlara hata verir, bağlantıyı düşürmez", async () => {
    const url = await start();
    const c = await client(url);
    c.send("{bozuk");
    c.send({ type: "playCard", card: "S2" });
    c.send({ type: "join", v: PROTOCOL_VERSION, code: "000000", name: "A" });
    c.send({ type: "join", v: 999, code: "000000", name: "A" });
    c.send({ type: "resume", v: PROTOCOL_VERSION, code: "000000", token: "0".repeat(32) });
    await c.until(() => c.messages.length >= 5);
    expect(c.messages.map((m) => (m.type === "error" ? m.code : m.type))).toEqual(["badMessage", "notInRoom", "notFound", "version", "badToken"]);
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
  });

  it("büyük sesli mesaj gerçek soketten geçer; büyük başka mesaj reddedilir", async () => {
    const url = await start();
    const a = await client(url);
    const b = await client(url);
    a.send({ type: "create", v: PROTOCOL_VERSION, game: "king", name: "Ali", rules: CLASSIC_RULES, botLevel: "easy", turnSeconds: 30 });
    await a.until(() => a.last("welcome") !== undefined);
    b.send({ type: "join", v: PROTOCOL_VERSION, code: a.last("welcome")!.code, name: "Banu" });
    await b.until(() => b.last("welcome") !== undefined);
    const audio = "A".repeat(200_000);
    a.send({ type: "voice", audio, mime: "audio/webm;codecs=opus", ms: 9_000 });
    await b.until(() => b.last("voice") !== undefined);
    expect(b.last("voice")).toMatchObject({ seat: 0, mime: "audio/webm;codecs=opus", ms: 9_000 });
    expect(b.last("voice")!.audio).toHaveLength(200_000);
    a.send(JSON.stringify({ type: "ready", pad: "x".repeat(20_000) }));
    await a.until(() => a.last("error")?.code === "badMessage");
    expect(a.ws.readyState).toBe(WebSocket.OPEN);
  });

  it("izinli olmayan kaynaktan bağlantıyı reddeder", async () => {
    const url = await start({ origins: ["https://izinli.example"] });
    await expect(client(url, "https://kotu.example")).rejects.toThrow();
    const ok = await client(url, "https://izinli.example");
    expect(ok.ws.readyState).toBe(WebSocket.OPEN);
  });

  it("çok hızlı mesaj gönderene hız sınırı uygular", async () => {
    const url = await start({ strictRate: true });
    const c = await client(url);
    for (let i = 0; i < 60; i++) c.send({ type: "ready" });
    await c.until(() => c.messages.some((m) => m.type === "error" && m.code === "rateLimited"));
  });
});

describe("lobi (gerçek soket)", () => {
  it("odadaki oyuncu çevrimiçi birine teklif gönderir; kabul eden odaya katılır", async () => {
    const url = await start();
    const secret = (n: number) => n.toString(16).padStart(32, "0");
    // Ali: oyun bağlantısı (oda) + lobi bağlantısı. Banu: yalnız lobi, sonra oda.
    const aliRoom = await client(url);
    aliRoom.send({ type: "create", game: "king", v: PROTOCOL_VERSION, name: "Ali", rules: CLASSIC_RULES, botLevel: "easy", turnSeconds: 0 });
    await aliRoom.until(() => aliRoom.last("welcome") !== undefined);
    const { code, token } = aliRoom.last("welcome")!;

    const ali = await client(url);
    const banu = await client(url);
    ali.send({ type: "hello", v: PROTOCOL_VERSION, secret: secret(1), name: "Ali", status: "lobby" });
    banu.send({ type: "hello", v: PROTOCOL_VERSION, secret: secret(2), name: null, status: "idle" });
    await banu.until(() => banu.last("lobbyWelcome") !== undefined);
    ali.send({ type: "watch", on: true });
    await ali.until(() => (ali.last("lobbyPlayers")?.players.length ?? 0) === 1);
    const target = ali.last("lobbyPlayers")!.players[0]!;
    expect(target).toMatchObject({ name: null, status: "idle", code: banu.last("lobbyWelcome")!.me.code });

    // Yanlış jetonla teklif reddedilir: başkasının odasına çağrılamaz.
    ali.send({ type: "invite", to: target.id, game: "king", room: code, token: "cd".repeat(16) });
    await ali.until(() => ali.last("error") !== undefined);
    expect(ali.last("error")!.code).toBe("notAllowed");

    ali.send({ type: "invite", to: target.id, game: "king", room: code, token });
    await banu.until(() => banu.last("invited") !== undefined);
    const invite = banu.last("invited")!.invite;
    expect(invite).toMatchObject({ room: code, game: "king", from: { name: "Ali" } });

    banu.send({ type: "inviteReply", invite: invite.id, accept: true });
    await ali.until(() => ali.last("inviteResult")?.result === "accepted");
    const banuRoom = await client(url);
    banuRoom.send({ type: "join", v: PROTOCOL_VERSION, code: invite.room, name: "Oyuncu-" + target.code });
    await aliRoom.until(() => aliRoom.last("room")?.room.seats.filter((x) => x.kind === "human").length === 2);
  });
});

describe("bot iş parçacığı havuzu", () => {
  it("derlenmiş iş parçacığında karar verir", async () => {
    const { build } = await import("rolldown");
    const dir = mkdtempSync(join(tmpdir(), "king-bot-"));
    try {
      await build({
        input: join(import.meta.dirname, "../src/botWorker.ts"),
        platform: "node",
        output: { file: join(dir, "botWorker.js"), format: "esm" },
        logLevel: "silent",
      });
      const pool = createWorkerPool(pathToFileURL(join(dir, "botWorker.js")), 2);
      try {
        const { createGame, viewFor } = await import("@king/engine");
        const { state } = createGame(CLASSIC_RULES, { seed: 3 });
        const answer = await pool.decide({ game: "king", view: viewFor(state, state.selector), level: "expert", seed: 1 });
        expect(answer.type).toBe("selectContract");
        // Sırası olmayan oyuncu için hata döner (oda Kolay karara düşer).
        const other = ((state.selector + 1) % 4) as 0 | 1 | 2 | 3;
        await expect(pool.decide({ game: "king", view: viewFor(state, other), level: "easy", seed: 1 })).rejects.toThrow();
      } finally {
        await pool.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
