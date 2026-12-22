/** Oda güvenliği ve oyalayan oyuncu: kurucunun çıkarması, süre aşımı, sürüm denetimi, hata koruması. */
import { defaultRules, type BaseView, type Rules } from "@king/games";
import { GAME_VERSIONS, PROTOCOL_VERSION, parseClientMessage, type GameClientMessage, type ModuleGameKind } from "@king/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inlineDecider, moduleOf } from "../src/bots.js";
import { IDLE_STRIKES, NO_LIMIT_CAP_SECONDS } from "../src/baseRoom.js";
import { RoomManager } from "../src/rooms.js";
import { FakeConn } from "./helpers.js";

let seed = 1;
beforeEach(() => {
  vi.useFakeTimers();
  seed = 1;
});
afterEach(() => vi.useRealTimers());
const random = () => ((seed = (seed * 48271) % 2147483647) - 1) / 2147483646;

class IpConn extends FakeConn {
  constructor(readonly ip: string) {
    super();
  }
}

function setup(extra: { decide?: typeof inlineDecider; maxRoomsPerIp?: number } = {}) {
  let n = 0;
  const manager = new RoomManager({
    decide: extra.decide ?? inlineDecider,
    random,
    token: () => (++n).toString(16).padStart(32, "0"),
    timing: { botMinMs: 5, botMaxMs: 10, trickHoldMs: 20, graceMs: 100, readyMs: 1000, idleMs: 60_000 },
    ...(extra.maxRoomsPerIp !== undefined ? { maxRoomsPerIp: extra.maxRoomsPerIp } : {}),
  });
  const send = (conn: FakeConn, message: GameClientMessage) => {
    const parsed = parseClientMessage(JSON.stringify(message));
    if (parsed === null) throw new Error(`Geçersiz: ${JSON.stringify(message)}`);
    return manager.message(conn, parsed as GameClientMessage);
  };
  return { manager, send };
}

const create = (game: ModuleGameKind, patch: object = {}): GameClientMessage => {
  const module = moduleOf(game);
  return {
    type: "create",
    v: PROTOCOL_VERSION,
    gv: GAME_VERSIONS,
    game,
    name: "Ali",
    rules: defaultRules<Rules>(module.fields),
    players: module.seats[0]!,
    botLevel: "easy",
    turnSeconds: 15,
    ...patch,
  } as GameClientMessage;
};
const viewOf = (conn: FakeConn) => conn.last("table")!.view as unknown as BaseView;

describe("oda güvenliği", () => {
  it("kurucu lobideki oyuncuyu çıkarır; çıkarılan aynı adresten yeniden giremez", () => {
    const { manager, send } = setup();
    const ali = new IpConn("1.1.1.1");
    const stranger = new IpConn("6.6.6.6");
    send(ali, create("okey"));
    const { code } = ali.last("welcome")!;
    send(stranger, { type: "join", v: PROTOCOL_VERSION, code, name: "Yabancı" });
    expect(stranger.last("welcome")!.seat).toBe(1);
    // Kurucu olmayan çıkaramaz.
    send(stranger, { type: "kick", seat: 0 });
    expect(stranger.last("error")!.code).toBe("notHost");
    send(ali, { type: "kick", seat: 1 });
    expect(stranger.last("closed")!.reason).toBe("kicked");
    expect(stranger.closed).toBe(true);
    expect(ali.room!.seats[1]!.kind).toBe("empty");
    const again = new IpConn("6.6.6.6");
    expect(send(again, { type: "join", v: PROTOCOL_VERSION, code, name: "Yabancı" })).toBe("kicked");
    // Başka biri oturabilir.
    const banu = new IpConn("2.2.2.2");
    send(banu, { type: "join", v: PROTOCOL_VERSION, code, name: "Banu" });
    expect(banu.last("welcome")!.seat).toBe(1);
    manager.closeAll();
  });

  it("bir adres en çok sınır kadar oda açar", () => {
    const { manager, send } = setup({ maxRoomsPerIp: 2 });
    const a = new IpConn("9.9.9.9");
    const b = new IpConn("9.9.9.9");
    const c = new IpConn("9.9.9.9");
    send(a, create("okey"));
    send(b, create("okey"));
    expect(send(c, create("okey"))).toBe("tooMany");
    manager.closeAll();
  });

  it("uygulama ile sunucunun oyun sürümü farklıysa girişte söylenir", () => {
    const { manager, send } = setup();
    const ali = new FakeConn();
    expect(send(ali, create("okey", { gv: { ...GAME_VERSIONS, okey: "00000000" } }))).toBe("gameVersion");
    send(ali, create("okey"));
    const { code } = ali.last("welcome")!;
    const banu = new FakeConn();
    expect(send(banu, { type: "join", v: PROTOCOL_VERSION, gv: { okey: "00000000" }, code, name: "Banu" })).toBe("gameVersion");
    expect(send(banu, { type: "join", v: PROTOCOL_VERSION, gv: GAME_VERSIONS, code, name: "Banu" })).toBeNull();
    manager.closeAll();
  });

  it("bot kararında beklenmeyen hata yalnız o odayı kapatır", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = setup({ decide: (() => Promise.resolve({ broken: true })) as unknown as typeof inlineDecider });
    const ali = new FakeConn();
    broken.send(ali, create("pisti", { players: 2 }));
    // Yedek "Kolay" hamle de reddedilirse masa donmasın: oda hata ile kapanır.
    const module = moduleOf("pisti");
    const decide = vi.spyOn(module, "decide").mockReturnValue({ broken: true } as never);
    broken.send(ali, { type: "start" });
    for (let i = 0; i < 60 && !ali.last("closed"); i++) await vi.advanceTimersByTimeAsync(1000);
    decide.mockRestore();
    expect(ali.last("closed")?.reason).toBe("error");
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});

describe("oyalayan oyuncu", () => {
  it(`üst üste ${IDLE_STRIKES} süre aşımında yerine yapay zekâ oynar; bir dokunuşla masaya döner`, async () => {
    const { manager, send } = setup();
    const ali = new FakeConn();
    const banu = new FakeConn();
    send(ali, create("tavla", { turnSeconds: 15 }));
    send(banu, { type: "join", v: PROTOCOL_VERSION, code: ali.last("welcome")!.code, name: "Banu" });
    send(ali, { type: "start" });
    const banuSeat = 1;
    // Banu hiç oynamaz; Ali oynar.
    for (let i = 0; i < 4000 && !(ali.room!.seats[banuSeat] as { away?: boolean }).away; i++) {
      const table = ali.last("table")!;
      if (table.pending.includes(0)) {
        const view = viewOf(ali);
        if (table.wait === "ready") send(ali, { type: "ready" });
        else send(ali, { type: "move", move: moduleOf("tavla").decide(view as never, "easy", random) as Record<string, unknown> });
      } else await vi.advanceTimersByTimeAsync(1000);
    }
    expect(ali.room!.seats[banuSeat]).toMatchObject({ kind: "human", away: true, connected: true });
    send(banu, { type: "back" });
    expect(banu.room!.seats[banuSeat]).toMatchObject({ away: false });
    manager.closeAll();
  });

  it("süre 'Yok' olsa da masa sonsuza dek beklemez", async () => {
    const { manager, send } = setup();
    const ali = new FakeConn();
    const banu = new FakeConn();
    send(ali, create("pisti", { players: 2, turnSeconds: 0 }));
    send(banu, { type: "join", v: PROTOCOL_VERSION, code: ali.last("welcome")!.code, name: "Banu" });
    send(ali, { type: "start" });
    const first = viewOf(ali);
    const waiting = first.turn!;
    // Ekranda süre görünmez.
    expect(ali.last("table")!.timerMs).toBeNull();
    await vi.advanceTimersByTimeAsync(NO_LIMIT_CAP_SECONDS * 1000 + 100);
    const after = viewOf(ali);
    expect(after.turn === waiting && after.events.length === first.events.length).toBe(false);
    manager.closeAll();
  });

  it("Okey'de çekme ve atma tek sıra: süre ikinci adımda baştan başlamaz", async () => {
    const { manager, send } = setup();
    const ali = new FakeConn();
    const banu = new FakeConn();
    send(ali, create("okey", { turnSeconds: 15 }));
    send(banu, { type: "join", v: PROTOCOL_VERSION, code: ali.last("welcome")!.code, name: "Banu" });
    send(ali, { type: "start" });
    // Ali'nin sırası gelene dek bekle (botlar ve Banu'nun süresi).
    for (let i = 0; i < 200 && !(ali.last("table")!.pending.includes(0) && (viewOf(ali) as unknown as { mustDraw?: boolean }).mustDraw !== false); i++) {
      if (ali.last("table")!.pending.includes(0)) break;
      await vi.advanceTimersByTimeAsync(500);
    }
    const view = viewOf(ali) as unknown as { turn: number; hand?: unknown[] };
    expect(view.turn).toBe(0);
    const before = ali.last("table")!.timerMs!;
    await vi.advanceTimersByTimeAsync(8000);
    const move = moduleOf("okey").decide(viewOf(ali) as never, "easy", random) as Record<string, unknown>;
    send(ali, { type: "move", move });
    const table = ali.last("table")!;
    if (table.pending.includes(0)) expect(table.timerMs!).toBeLessThan(before - 4000);
    manager.closeAll();
  });
});
