import { CLASSIC_RULES, SEATS, createGame, createRandom, viewFor, type Seat, type TableRules } from "@king/engine";
import type { BotLevel, TurnSeconds } from "@king/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inlineDecider } from "../src/bots.js";
import { Room, SELECT_TIME_FACTOR, type RoomTiming } from "../src/room.js";
import { FakeConn, simpleMove, testToken } from "./helpers.js";

const TIMING: RoomTiming = {
  botMinMs: 10,
  botMaxMs: 10,
  trickHoldMs: 0,
  graceMs: 1_000,
  lobbyGraceMs: 30_000,
  readyMs: 5_000,
  idleMs: 60_000,
  pausedIdleMs: 180_000,
  pauseSkipMs: 20_000,
  announceMs: 500,
  rematchStartMs: 2_000,
  rematchJoinMs: 20_000,
};

function makeRoom(
  opts: { rules?: TableRules; turnSeconds?: TurnSeconds; botLevel?: BotLevel; random?: () => number; onClose?: () => void } = {},
) {
  return new Room({
    code: "123456",
    rules: opts.rules ?? CLASSIC_RULES,
    botLevel: opts.botLevel ?? "easy",
    turnSeconds: opts.turnSeconds ?? 0,
    timing: TIMING,
    decide: inlineDecider,
    random: opts.random ?? createRandom(5),
    token: testToken,
    ...(opts.onClose ? { onClose: opts.onClose } : {}),
  });
}

/** İnsanların bekleyen kararlarını verir; zamanı ilerletir. Oyun bitene ya da `until` doğru olana dek. */
async function drive(room: Room, conns: Map<Seat, FakeConn>, until: () => boolean, maxSteps = 20_000): Promise<void> {
  for (let i = 0; i < maxSteps && !until(); i++) {
    let acted = false;
    for (const [seat, conn] of conns) {
      const game = conn.game;
      if (!game || conn.closed) continue;
      const move = simpleMove(game);
      if (move && room.handle(seat, move) === null) acted = true;
    }
    if (!acted) await vi.advanceTimersByTimeAsync(10);
  }
  if (!until()) throw new Error("drive: koşul sağlanmadı");
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("lobi", () => {
  it("koltuklar sırayla dolar, beşinci oyuncu giremez, kurucu başlatır", () => {
    const room = makeRoom();
    const conns = [0, 1, 2, 3, 4].map(() => new FakeConn());
    expect(conns.slice(0, 4).map((c, i) => room.join(c, `Oyuncu ${i}`))).toEqual([0, 1, 2, 3]);
    expect(room.join(conns[4]!, "Fazla")).toBe("full");
    expect(conns[2]!.last("welcome")).toMatchObject({ code: "123456", seat: 2 });
    const info = conns[0]!.room!;
    expect(info.host).toBe(0);
    expect(info.seats.map((s) => s.kind)).toEqual(["human", "human", "human", "human"]);
    expect(room.handle(1, { type: "start" })).toBe("notHost");
    expect(room.handle(0, { type: "start" })).toBeNull();
    expect(conns[1]!.room!.phase).toBe("playing");
    expect(room.join(new FakeConn(), "Geç")).toBe("notAllowed");
  });

  it("boş koltuklara seçilen seviyede yapay zekâ oturur", () => {
    const room = makeRoom({ botLevel: "hard" });
    const conn = new FakeConn();
    room.join(conn, "Tek");
    room.handle(0, { type: "start" });
    expect(conn.room!.seats.slice(1)).toEqual([
      { kind: "bot", level: "hard" },
      { kind: "bot", level: "hard" },
      { kind: "bot", level: "hard" },
    ]);
  });

  it("lobiden çıkan koltuğu boşaltır; kurucu çıkınca kuruculuk geçer; kimse kalmazsa oda kapanır", () => {
    const onClose = vi.fn();
    const room = makeRoom({ onClose });
    const [a, b] = [new FakeConn(), new FakeConn()];
    room.join(a, "A");
    room.join(b, "B");
    room.handle(0, { type: "leave" });
    expect(a.last("closed")).toEqual({ type: "closed", reason: "left" });
    expect(b.room!.host).toBe(1);
    expect(b.room!.seats[0]).toEqual({ kind: "empty" });
    expect(room.join(new FakeConn(), "C")).toBe(0);
    room.handle(0, { type: "leave" });
    room.handle(1, { type: "leave" });
    expect(onClose).toHaveBeenCalledOnce();
    expect(room.isClosed).toBe(true);
  });

  it("lobide bağlantısı kopan oyuncu lobi bekleme süresinde dönebilir, sonra koltuğu boşalır", async () => {
    const room = makeRoom();
    const [a, b] = [new FakeConn(), new FakeConn()];
    room.join(a, "A");
    room.join(b, "B");
    const token = b.last("welcome")!.token;
    room.disconnect(1, b);
    expect(a.room!.seats[1]).toMatchObject({ kind: "human", connected: false });
    const b2 = new FakeConn();
    expect(room.resume(b2, token)).toBe(1);
    expect(a.room!.seats[1]).toMatchObject({ connected: true });
    room.disconnect(1, b2);
    // Oyundaki kısa bekleme lobide geçerli değil: koltuk hâlâ tutulur.
    await vi.advanceTimersByTimeAsync(TIMING.graceMs + 1);
    expect(a.room!.seats[1]).toMatchObject({ kind: "human", connected: false });
    await vi.advanceTimersByTimeAsync(TIMING.lobbyGraceMs);
    expect(a.room!.seats[1]).toEqual({ kind: "empty" });
    expect(room.resume(new FakeConn(), token)).toBe("badToken");
  });

  it("lobide tek başına bekleyen kurucunun bağlantısı kopunca oda hemen kapanmaz, dönebilir", async () => {
    const onClose = vi.fn();
    const room = makeRoom({ onClose });
    const a = new FakeConn();
    room.join(a, "A");
    const token = a.last("welcome")!.token;
    room.disconnect(0, a);
    await vi.advanceTimersByTimeAsync(TIMING.graceMs * 10);
    expect(room.isClosed).toBe(false);
    expect(room.resume(new FakeConn(), token)).toBe(0);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("oyun", () => {
  it("bir insan ve üç yapay zekâyla parti sonuna kadar oynanır", async () => {
    const room = makeRoom();
    const conn = new FakeConn();
    room.join(conn, "Ben");
    room.handle(0, { type: "start" });
    await drive(room, new Map([[0, conn]]), () => conn.room!.phase === "over");
    const view = conn.game!.view;
    expect(view.phase).toBe("gameOver");
    expect(view.history.length).toBe(view.totalHands);
    expect(conn.messages.filter((m) => m.type === "error")).toEqual([]);
  });

  it("dört insanla parti sonuna kadar oynanır; herkes yalnız kendi elini görür", async () => {
    const room = makeRoom();
    const conns = new Map<Seat, FakeConn>(SEATS.map((s) => [s, new FakeConn()]));
    for (const [s, c] of conns) room.join(c, `Oyuncu ${s}`);
    room.handle(0, { type: "start" });
    await drive(room, conns, () => conns.get(0)!.room!.phase === "over");
    for (const [seat, conn] of conns) {
      for (const m of conn.messages) {
        if (m.type !== "game") continue;
        expect(Object.keys(m).sort()).toEqual(["events", "pending", "timerMs", "type", "view", "wait"]);
        expect(m.view.seat).toBe(seat);
        expect(m.view.hand.length).toBe(m.view.handCounts[seat]);
        // Olaylar dağıtım içermez: kart yalnız oynanınca görünür.
        expect(JSON.stringify(m.events)).not.toMatch(/"hand"|"hands"|"rng"/);
      }
      expect(conn.game!.view.phase).toBe("gameOver");
    }
    // Herkes aynı sonucu görür.
    const totals = [...conns.values()].map((c) => c.game!.view.totals);
    expect(new Set(totals.map((t) => JSON.stringify(t))).size).toBe(1);
  });

  it("sırası olmayan, yasal olmayan ve oyun dışı eylemleri reddeder", () => {
    const room = makeRoom();
    const conns = new Map<Seat, FakeConn>(SEATS.map((s) => [s, new FakeConn()]));
    for (const [s, c] of conns) room.join(c, `O${s}`);
    expect(room.handle(0, { type: "playCard", card: "S2" })).toBe("notAllowed");
    room.handle(0, { type: "start" });
    const game = conns.get(0)!.game!;
    const selector = game.view.selector;
    const other = ((selector + 1) % 4) as Seat;
    expect(room.handle(other, { type: "selectContract", contract: "kupa", trump: null })).toBe("notAllowed");
    // İlk 4 elde koz seçilemez (Klasik: firstHandsPenaltyOnly 4).
    expect(room.handle(selector, { type: "selectContract", contract: "koz", trump: "S" })).toBe("notAllowed");
    expect(room.handle(selector, { type: "ready" })).toBe("notAllowed");
    expect(room.handle(selector, { type: "selectContract", contract: "kupa", trump: null })).toBeNull();
    const turn = conns.get(selector)!.game!.view;
    const illegal = turn.hand.find((c) => c.startsWith("H") && turn.hand.some((d) => !d.startsWith("H")));
    if (illegal) expect(room.handle(selector, { type: "playCard", card: illegal })).toBe("notAllowed");
    expect(room.handle(selector, { type: "playCard", card: "S14" }) === null || !turn.hand.includes("S14")).toBe(true);
  });

  it("kontrat seçilince yapay zekâ ilk kartı duyuru süresi bitmeden atmaz", async () => {
    let checked = false;
    for (let seed = 1; seed <= 30 && !checked; seed++) {
      const room = makeRoom({ random: createRandom(seed) });
      const conn = new FakeConn();
      room.join(conn, "Ben");
      room.handle(0, { type: "start" });
      if (conn.game!.view.selector === 0) continue;
      await drive(room, new Map(), () => conn.game!.view.phase === "play");
      const view = conn.game!.view;
      if (view.turn === 0) continue;
      expect(view.currentTrick.plays).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(TIMING.announceMs - 50);
      expect(conn.game!.view.currentTrick.plays).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(100);
      expect(conn.game!.view.currentTrick.plays.length).toBeGreaterThan(0);
      checked = true;
    }
    expect(checked).toBe(true);
  });

  it("sıra süresi dolunca oyuncunun yerine yapay zekâ oynar", async () => {
    const room = makeRoom({ turnSeconds: 15 });
    const conn = new FakeConn();
    room.join(conn, "Yavaş");
    room.handle(0, { type: "start" });
    // Klasik King'de ilk seçen ♦2 sahibidir; insanın sırası gelene dek bekle.
    await drive(room, new Map(), () => conn.game!.pending.includes(0) && conn.game!.wait === "turn");
    const before = conn.game!;
    const time = before.view.phase === "select" ? 15_000 * SELECT_TIME_FACTOR : 15_000;
    expect(before.timerMs).toBe(time);
    await vi.advanceTimersByTimeAsync(time - 1_000);
    expect(conn.game).toBe(before);
    await vi.advanceTimersByTimeAsync(1_100);
    expect(conn.game).not.toBe(before);
    const acted = conn.messages.flatMap((m) => (m.type === "game" ? m.events : [])).filter((e) => "seat" in e && e.seat === 0);
    expect(acted.length).toBeGreaterThan(0);
    // Tek hamlelik devralma: oyuncu uzakta sayılmaz.
    expect(conn.room!.seats[0]).toMatchObject({ away: false, connected: true });
  });

  it("kontrat seçiminin süresi kart atmanın 4 katı; seçenin ilk kartı yeniden tek süreyle başlar", async () => {
    const room = makeRoom({ turnSeconds: 30, rules: { ...CLASSIC_RULES, firstSelector: "manual" } });
    const conn = new FakeConn();
    room.join(conn, "Ali");
    room.handle(0, { type: "start" });
    await drive(room, new Map(), () => conn.game!.view.phase === "select" && conn.game!.pending.includes(0));
    expect(conn.game!.timerMs).toBe(120_000);
    await vi.advanceTimersByTimeAsync(100_000);
    expect(conn.game!.view.phase).toBe("select");
    room.handle(0, { type: "selectContract", contract: "rifki", trump: null });
    await drive(room, new Map(), () => conn.game!.view.phase === "play" && conn.game!.wait === "turn" && conn.game!.pending.includes(0));
    expect(conn.game!.timerMs).toBeGreaterThanOrEqual(30_000);
    expect(conn.game!.timerMs).toBeLessThan(40_000);
  });

  it("bağlantısı kopan oyuncunun yerine bekleme süresinden sonra yapay zekâ oynar; dönünce koltuğu geri alır", async () => {
    const room = makeRoom();
    const [a, b] = [new FakeConn(), new FakeConn()];
    room.join(a, "A");
    room.join(b, "B");
    const token = b.last("welcome")!.token;
    room.handle(0, { type: "start" });
    room.disconnect(1, b);
    expect(a.room!.seats[1]).toMatchObject({ connected: false, away: false });
    // Bekleme süresinde B'nin sırası gelirse oyun onu bekler.
    await drive(room, new Map([[0, a]]), () => a.room!.seats[1]!.kind === "human" && (a.room!.seats[1] as { away: boolean }).away);
    const handsBefore = a.game!.view.handCounts[1];
    await drive(room, new Map([[0, a]]), () => a.game!.view.handCounts[1] < handsBefore || a.game!.view.phase !== "play");
    // Döner: koltuk, görüş ve sıra geri gelir.
    const b2 = new FakeConn();
    expect(room.resume(b2, token)).toBe(1);
    expect(b2.last("welcome")).toMatchObject({ seat: 1, token });
    expect(b2.game!.view.seat).toBe(1);
    expect(a.room!.seats[1]).toEqual({ kind: "human", name: "B", connected: true, away: false });
    await drive(room, new Map([[0, a], [1, b2]]), () => a.room!.phase === "over");
  });

  it("aynı jetonla ikinci bağlantı eskisini kapatır", () => {
    const room = makeRoom();
    const a = new FakeConn();
    room.join(a, "A");
    const token = a.last("welcome")!.token;
    const a2 = new FakeConn();
    expect(room.resume(a2, token)).toBe(0);
    expect(a.last("closed")).toEqual({ type: "closed", reason: "replaced" });
    expect(a.closed).toBe(true);
    // Eski bağlantının kopması yeni bağlantıyı etkilemez.
    room.disconnect(0, a);
    expect(a2.room!.seats[0]).toMatchObject({ connected: true });
  });

  it("oyundan çıkan oyuncunun yerine yapay zekâ oynar, jetonu geçersizleşir", async () => {
    const room = makeRoom();
    const [a, b] = [new FakeConn(), new FakeConn()];
    room.join(a, "A");
    room.join(b, "B");
    const token = a.last("welcome")!.token;
    room.handle(0, { type: "start" });
    room.handle(0, { type: "leave" });
    expect(b.room!.seats[0]).toMatchObject({ kind: "human", name: "A", away: true, connected: false });
    expect(b.room!.host).toBe(1);
    expect(room.resume(new FakeConn(), token)).toBe("badToken");
    await drive(room, new Map([[1, b]]), () => b.room!.phase === "over");
    // Kurucu yeni parti başlatır; çıkanın yerine bot oturur.
    expect(room.handle(1, { type: "rematch" })).toBeNull();
    expect(b.room!.phase).toBe("playing");
    expect(b.room!.seats[0]).toEqual({ kind: "bot", level: "easy" });
    expect(b.game!.view.history).toEqual([]);
  });

  it("bağlı kimse kalmayınca oyun durur, oda süre sonunda kapanır", async () => {
    const onClose = vi.fn();
    const room = makeRoom({ onClose });
    const a = new FakeConn();
    room.join(a, "A");
    const token = a.last("welcome")!.token;
    room.handle(0, { type: "start" });
    room.disconnect(0, a);
    await vi.advanceTimersByTimeAsync(TIMING.graceMs + 5_000);
    const a2 = new FakeConn();
    room.resume(a2, token);
    // Bekleme süresinden sonra bile oyun ilerlememiş olmalı (bağlı kimse yoktu).
    expect(a2.game!.view.history).toEqual([]);
    expect(a2.game!.pending.length).toBe(1);
    room.disconnect(0, a2);
    await vi.advanceTimersByTimeAsync(TIMING.idleMs + 1);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("zayıf koz elinde insan karar verene dek kart oynanmaz; 'eli tut' ile oyun sürer", async () => {
    // Naturel düzende ilk el koz; ilk seçen 0. koltuk (manuel). 0. koltuğa zayıf el düşen tohumu bul.
    const rules: TableRules = { ...CLASSIC_RULES, selectionMode: "naturel", naturelOrder: ["koz", "koz"], firstSelector: "manual" };
    let seed = 0;
    for (let s = 1; s < 200_000; s++) {
      const { state } = createGame(rules, { seed: s, firstSelector: 0 });
      if (state.hands[1].every((c) => Number(c.slice(1)) <= 10)) {
        seed = s;
        break;
      }
    }
    expect(seed).toBeGreaterThan(0);
    const values = [seed / 2 ** 32];
    const fallback = createRandom(9);
    const room = makeRoom({ rules, random: () => values.shift() ?? fallback() });
    const [a, b] = [new FakeConn(), new FakeConn()];
    room.join(a, "A");
    room.join(b, "B");
    room.handle(0, { type: "start" });
    expect(viewFor(createGame(rules, { seed, firstSelector: 0 }).state, 1).hand).toEqual(b.game!.view.hand);
    expect(room.handle(0, { type: "selectContract", contract: "koz", trump: "S" })).toBeNull();
    expect(b.game!.wait).toBe("redeal");
    expect(b.game!.pending).toEqual([1]);
    expect(a.game!.pending).toEqual([1]);
    expect(room.handle(0, { type: "playCard", card: a.game!.view.hand[0]! })).toBe("notAllowed");
    expect(room.handle(0, { type: "keepHand" })).toBe("notAllowed");
    expect(room.handle(1, { type: "keepHand" })).toBeNull();
    expect(a.game!.wait).toBe("turn");
    expect(a.game!.pending).toEqual([0]);
    expect(room.handle(1, { type: "requestRedeal" })).toBe("notAllowed");
  });

  it("zayıf koz elinde yeniden dağıtım istenir", () => {
    const rules: TableRules = { ...CLASSIC_RULES, selectionMode: "naturel", naturelOrder: ["koz", "koz"], firstSelector: "manual" };
    let seed = 0;
    for (let s = 1; s < 200_000 && seed === 0; s++) {
      if (createGame(rules, { seed: s, firstSelector: 0 }).state.hands[0].every((c) => Number(c.slice(1)) <= 10)) seed = s;
    }
    const values = [seed / 2 ** 32];
    const fallback = createRandom(9);
    const room = makeRoom({ rules, random: () => values.shift() ?? fallback() });
    const a = new FakeConn();
    room.join(a, "A");
    room.handle(0, { type: "start" });
    room.handle(0, { type: "selectContract", contract: "koz", trump: "S" });
    expect(a.game!.wait).toBe("redeal");
    const hand = a.game!.view.hand;
    expect(room.handle(0, { type: "requestRedeal" })).toBeNull();
    const events = a.game!.events.map((e) => e.type);
    expect(events).toEqual(["redealRequested", "handDealt"]);
    expect(a.game!.view.hand).not.toEqual(hand);
    expect(a.game!.view.phase).toBe("select");
  });
});
