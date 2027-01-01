import { CLASSIC_RULES, createRandom, type Seat } from "@king/engine";
import { defaultRules, type Rules } from "@king/games";
import { parseClientMessage, type ModuleGameKind, type TurnSeconds } from "@king/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inlineDecider, moduleOf } from "../src/bots.js";
import { ModuleRoom } from "../src/moduleRoom.js";
import { Room } from "../src/room.js";
import { FakeConn, simpleMove, testToken } from "./helpers.js";

/** Ara verme: oyunu durdurma ve yerine yapay zekâ bırakma. */

const common = (turnSeconds: TurnSeconds) => ({
  code: "123456",
  botLevel: "easy" as const,
  turnSeconds,
  timing: { botMinMs: 10, botMaxMs: 10, trickHoldMs: 0, announceMs: 0, graceMs: 1_000, readyMs: 5_000, idleMs: 60_000, pausedIdleMs: 180_000, pauseSkipMs: 20_000 },
  decide: inlineDecider,
  random: createRandom(5),
  token: testToken,
});
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

function king(turnSeconds: TurnSeconds = 30) {
  const room = new Room({ ...common(turnSeconds), rules: { ...CLASSIC_RULES, firstSelector: "manual" } });
  const ali = new FakeConn();
  const veli = new FakeConn();
  room.join(ali, "Ali");
  room.join(veli, "Veli");
  room.handle(0, { type: "start" });
  return { room, ali, veli };
}
function table(game: ModuleGameKind, people = 2, turnSeconds: TurnSeconds = 30) {
  const module = moduleOf(game);
  const room = new ModuleRoom({ ...common(turnSeconds), game, rules: defaultRules<Rules>(module.fields), players: module.seats[0]! });
  const conns = Array.from({ length: people }, (_, i) => {
    const conn = new FakeConn();
    room.join(conn, `Oyuncu ${i}`);
    return conn;
  });
  room.handle(0, { type: "start" });
  return { room, conns };
}
const statusOf = (conn: FakeConn, seat: number) => conn.room!.seats[seat] as { away: boolean; resting?: boolean };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("oyunu durdurma", () => {
  it("herkese kimin durdurduğu gider; hiçbir hamle ve süre işlemez; durduran sürdürünce kalan süre aynıdır", async () => {
    const { room, ali, veli } = king();
    expect(ali.game!.pending).toEqual([0]);
    await wait(12_000);
    expect(room.handle(1, { type: "pause", how: "stop" })).toBeNull();
    expect(ali.room!.pause).toEqual({ seat: 1, ms: 0, skipMs: 20_000 });
    expect(ali.game).toMatchObject({ pending: [], wait: null, timerMs: null });
    const frozen = ali.game!.view;
    expect(room.handle(0, { type: "selectContract", contract: "rifki", trump: null })).toBe("notAllowed");

    // Sıra süresinden çok daha uzun ara: kimse oynamaz, kimse uzakta sayılmaz.
    await wait(100_000);
    room.handle(0, { type: "sync" });
    expect(ali.game!.view).toEqual(frozen);
    expect(ali.room!.pause).toEqual({ seat: 1, ms: 100_000, skipMs: 0 });
    expect(statusOf(ali, 0).away).toBe(false);

    expect(room.handle(1, { type: "unpause" })).toBeNull();
    expect(veli.room!.pause).toBeUndefined();
    expect(ali.game).toMatchObject({ pending: [0], wait: "turn", timerMs: 108_000 });
    expect(statusOf(ali, 1).away).toBe(false);
  });

  it("öbür oyuncu ancak bekleme payı dolunca sürdürür; durduranın yerine yapay zekâ oynar, dönebilir", async () => {
    const { room, ali } = king();
    room.handle(0, { type: "pause", how: "stop" });
    await wait(19_000);
    expect(room.handle(1, { type: "unpause" })).toBe("notAllowed");
    await wait(1_000);
    expect(room.handle(1, { type: "unpause" })).toBeNull();
    expect(ali.room!.pause).toBeUndefined();
    expect(statusOf(ali, 0)).toMatchObject({ away: true, resting: true });
    await wait(50);
    expect(ali.game!.view.contract).not.toBeNull();
    room.handle(0, { type: "back" });
    expect(statusOf(ali, 0).away).toBe(false);
    expect(statusOf(ali, 0).resting).toBeUndefined();
  });

  it("art arda durduran aynı payı yeniden alamaz: bekletme süreleri toplanır", async () => {
    const { room, ali } = king();
    room.handle(0, { type: "pause", how: "stop" });
    await wait(15_000);
    room.handle(0, { type: "unpause" });
    room.handle(0, { type: "pause", how: "stop" });
    expect(ali.room!.pause).toEqual({ seat: 0, ms: 0, skipMs: 5_000 });
    room.handle(0, { type: "unpause" });
    room.handle(1, { type: "pause", how: "stop" });
    expect(ali.room!.pause!.skipMs).toBe(20_000);
  });

  it("durduran odadan çıkarsa oyun sürer; bağlantısı koparsa ara sürer ve dönünce kendisi sürdürür", async () => {
    const { room, ali, veli } = king();
    room.handle(1, { type: "pause", how: "stop" });
    const token = veli.last("welcome")!.token;
    room.disconnect(1, veli);
    await wait(5_000);
    expect(ali.room!.pause?.seat).toBe(1);
    const again = new FakeConn();
    expect(room.resume(again, token)).toBe(1);
    expect(again.room!.pause).toMatchObject({ seat: 1, ms: 5_000 });
    expect(again.game!.pending).toEqual([]);
    room.handle(1, { type: "unpause" });
    expect(ali.game!.pending).toEqual([0]);

    room.handle(1, { type: "pause", how: "stop" });
    room.handle(1, { type: "leave" });
    expect(ali.room!.pause).toBeUndefined();
    expect(ali.game!.pending).toEqual([0]);
  });

  it("durdurulmuş oda, herkes telefonu bıraksa da daha uzun bekler", async () => {
    const { room, ali, veli } = king();
    room.handle(0, { type: "pause", how: "stop" });
    room.disconnect(0, ali);
    room.disconnect(1, veli);
    await wait(170_000);
    expect(room.isClosed).toBe(false);
    await wait(11_000);
    expect(room.isClosed).toBe(true);
  });

  it("lobide ve oyun bitince durdurulamaz; bozuk mesaj okunmaz", () => {
    const room = new Room({ ...common(30), rules: CLASSIC_RULES });
    room.join(new FakeConn(), "Ali");
    expect(room.handle(0, { type: "pause", how: "stop" })).toBe("notAllowed");
    expect(room.handle(0, { type: "unpause" })).toBeNull();
    expect(parseClientMessage('{"type":"pause","how":"stop"}')).toEqual({ type: "pause", how: "stop" });
    expect(parseClientMessage('{"type":"pause","how":"forever"}')).toBeNull();
    expect(parseClientMessage('{"type":"unpause","x":1}')).toEqual({ type: "unpause" });
  });

  it("öbür oyunlarda da durur (okey); el özeti beklerken de", async () => {
    const { room, conns } = table("okey");
    room.handle(1, { type: "pause", how: "stop" });
    const before = conns[0]!.last("table")!.view;
    await wait(200_000);
    room.handle(0, { type: "sync" });
    expect(conns[0]!.last("table")!.view).toEqual(before);
    room.handle(1, { type: "unpause" });
    await wait(200_000);
    expect(conns[0]!.last("table")!.view).not.toEqual(before);
  });

  it("gerçek zamanlı yarışta kelimenin süresi de durur; dört kişiden kalabalıkta durdurulamaz", async () => {
    const { room, conns } = table("kelimeYarisi", 2);
    await wait(3_000);
    room.handle(0, { type: "pause", how: "stop" });
    const clock = () => (conns[1]!.last("table")!.view as { clock: number }).clock;
    const at = clock();
    await wait(300_000);
    room.handle(1, { type: "sync" });
    expect(clock()).toBe(at);
    room.handle(0, { type: "unpause" });
    await wait(1_000);
    room.handle(1, { type: "sync" });
    expect(clock()).toBe(at + 1_000);

    expect(table("kelimeYarisi", 4).room.handle(0, { type: "pause", how: "stop" })).toBeNull();
    const crowd = table("kelimeYarisi", 5);
    expect(crowd.room.handle(0, { type: "pause", how: "stop" })).toBe("notAllowed");
    expect(crowd.room.handle(0, { type: "pause", how: "bot" })).toBeNull();
  });
});

describe("yerine yapay zekâ bırakma", () => {
  it("oyun sürer; yeniden bağlanınca bile kendisi dönene dek yapay zekâ oynar; hamle yapınca döner", async () => {
    const { room, ali, veli } = king();
    expect(room.handle(0, { type: "pause", how: "bot" })).toBeNull();
    expect(ali.room!.pause).toBeUndefined();
    expect(statusOf(veli, 0)).toMatchObject({ away: true, resting: true });
    await wait(50);
    expect(ali.game!.view.contract).not.toBeNull();

    const again = new FakeConn();
    room.resume(again, ali.last("welcome")!.token);
    expect(statusOf(again, 0).away).toBe(true);

    // Sıra yeniden gelince kendi kartını atabilir: masaya dönmüş sayılır.
    const conns = new Map<Seat, FakeConn>([[1, veli]]);
    for (let i = 0; i < 200 && !again.game!.pending.includes(0); i++) {
      for (const [seat, conn] of conns) {
        const move = simpleMove(conn.game!);
        if (move) room.handle(seat, move);
      }
      await wait(5);
    }
    expect(again.game!.pending).toEqual([0]);
    expect(room.handle(0, simpleMove(again.game!)!)).toBeNull();
    expect(statusOf(again, 0).away).toBe(false);
  });

  it("yerine yapay zekâ oynarken durduran oyuncu masaya dönmüş olur", () => {
    const { room, ali } = king();
    room.handle(0, { type: "pause", how: "bot" });
    room.handle(0, { type: "pause", how: "stop" });
    expect(ali.room!.pause?.seat).toBe(0);
    expect(statusOf(ali, 0).away).toBe(false);
    room.handle(0, { type: "unpause" });
    expect(ali.game!.pending).toEqual([0]);
  });
});
