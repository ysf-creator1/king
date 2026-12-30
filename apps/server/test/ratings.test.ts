import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaultRules, type Rules } from "@king/games";
import { GAME_KINDS, GAME_STEPS, PROTOCOL_VERSION, TITLE_SLACK, TOTAL_STEPS, parseClientMessage, titleFor, type ClientMessage, type GameClientMessage, type LobbyClientMessage, type ModuleGameKind } from "@king/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inlineDecider, moduleOf } from "../src/bots.js";
import { Lobby, MAX_WRONG_CARRY, playerId } from "../src/lobby.js";
import { GAME_SPEED, Ratings, placesOf, rate, repeatWeight, type Entrant, type SeatResult } from "../src/ratings.js";
import { RoomManager } from "../src/rooms.js";
import { FakeConn } from "./helpers.js";

const who = (id: string | null, over: Partial<Entrant> = {}): Entrant => ({ id, points: 1000, matches: 20, team: 0, place: 0, quit: null, away: false, ...over });
const seats = (...list: Partial<Entrant>[]) => list.map((x, i) => who(`p${i}`, { team: i, place: i, ...x }));

describe("puan hesabı", () => {
  it("eşit iki oyuncu: kazananın aldığı kaybedenin verdiği kadar", () => {
    expect(rate(seats({}, {}), 40)).toEqual([20, -20]);
  });
  it("güçlüyü yenmek çok, zayıfı yenmek az kazandırır", () => {
    const [strong] = rate(seats({ points: 1000 }, { points: 1400 }), 40);
    const [weak] = rate(seats({ points: 1400 }, { points: 1000 }), 40);
    expect(strong!).toBeGreaterThan(35);
    expect(weak!).toBeLessThan(5);
  });
  it("berabere: eşitlerde değişmez, zayıf olan kazanır", () => {
    expect(rate(seats({ place: 0 }, { place: 0 }), 40)).toEqual([0, 0]);
    expect(rate(seats({ place: 0, points: 900 }, { place: 0, points: 1100 }), 40)[0]!).toBeGreaterThan(0);
  });
  it("dört kişide ikinci de biraz kazanır, toplam sıfırdır", () => {
    const d = rate(seats({}, {}, {}, {}), 24) as number[];
    expect(d[0]!).toBeGreaterThan(d[1]!);
    expect(d[1]!).toBeGreaterThan(0);
    expect(d[2]!).toBeLessThan(0);
    expect(d.reduce((a, b) => a + b, 0)).toBeCloseTo(0);
  });
  it("eşli oyunda eşler birbiriyle karşılaştırılmaz, takımın ortalaması geçer", () => {
    const d = rate(seats({ team: 0, place: 0, points: 1200 }, { team: 1, place: 1 }, { team: 0, place: 0, points: 800 }, { team: 1, place: 1 }), 24);
    expect(d).toEqual([12, -12, 12, -12]);
  });
  it("karşısında insan yoksa sayılmaz; bot az etkiler", () => {
    expect(rate(seats({}, { id: null }), 40)).toEqual([null, null]);
    expect(rate(seats({ team: 0 }, { id: null, team: 1 }, { team: 0 }, { id: null, team: 1 }), 40)).toEqual([null, null, null, null]);
    const [withBot] = rate(seats({}, {}, { id: null }), 40);
    const [withHuman] = rate(seats({}, {}, {}), 40);
    expect(withBot!).toBeLessThan(withHuman!);
  });
  it("ilk maçlar iki kat oynar", () => {
    expect(rate(seats({ matches: 0 }, {}), 40)).toEqual([40, -20]);
  });
  it("kaçan yenilir; önce kalkan sonra kalkana da yenilir; yarıda kalan partide kalanlar birbirini etkilemez", () => {
    expect(rate(seats({ place: null, quit: 0 }, { place: null }), 40)).toEqual([-20, 20]);
    expect(rate(seats({ place: null, quit: 1 }, { place: null, quit: 0 }), 40)).toEqual([20, -20]);
    // Yerine oynayan yapay zekâ kazansa da kaçan kazanmaz.
    expect(rate(seats({ place: 0, quit: 0 }, { place: 1 }), 40)).toEqual([-20, 20]);
    const d = rate(seats({ place: null, quit: 0 }, { place: null }, { place: null }), 40) as number[];
    expect(d[0]).toBe(-20);
    expect(d[1]).toBe(10);
  });
  it("parti bittiğinde masada olmayan kazanamaz ama kaybeder", () => {
    expect(rate(seats({ away: true }, {}), 40)).toEqual([null, null]);
    expect(rate(seats({}, { away: true }), 40)).toEqual([20, -20]);
  });
  it("eşi kaçan, onsuz kaybederse puan yitirmez", () => {
    const d = rate(seats({ team: 0, place: 1, quit: 0 }, { team: 1, place: 0 }, { team: 0, place: 1 }, { team: 1, place: 0 }), 24);
    expect(d[0]).toBe(-12);
    expect(d[2]).toBeNull();
    expect(d[1]!).toBeGreaterThan(0);
  });
  it("aynı kimlikle iki koltuk: birbirine puan veremez", () => {
    expect(rate(seats({ id: "x" }, { id: "x" }), 40)).toEqual([null, null]);
  });
  it("aynı iki kişinin maçları gün içinde giderek az sayılır", () => {
    expect([0, 4, 5, 10].map(repeatWeight)).toEqual([1, 1, 0.5, 0.25]);
  });
  it("her oyunun hızı var", () => {
    for (const kind of GAME_KINDS) expect(GAME_SPEED[kind]).toBeGreaterThan(0);
  });
});

describe("sıralama", () => {
  const alone = (s: number) => s;
  it("yüksek ya da düşük puanın iyi olduğu kazanandan anlaşılır", () => {
    expect(placesOf([50, 80, 20, 50], [1], alone)).toEqual([1, 0, 2, 1]);
    expect(placesOf([50, 80, 20, 50], [2], alone)).toEqual([1, 2, 0, 1]);
  });
  it("eşlerin puanı toplanır; berabere herkes aynı sırada; süreyle kazanan önde", () => {
    expect(placesOf([10, 90, 30, 0], [0, 2], (s) => s % 2)).toEqual([0, 1, 0, 1]);
    expect(placesOf([1, 1], [], alone)).toEqual([0, 0]);
    expect(placesOf([5, 5, 3], [1], alone)).toEqual([1, 0, 2]);
  });
});

describe("unvan", () => {
  it("sınırda atlar, 20 puanlık payın altında düşer", () => {
    expect(titleFor(1099, GAME_STEPS)).toBe(0);
    expect(titleFor(1100, GAME_STEPS)).toBe(1);
    expect(titleFor(1100 - TITLE_SLACK, GAME_STEPS, 1)).toBe(1);
    expect(titleFor(1100 - TITLE_SLACK - 1, GAME_STEPS, 1)).toBe(0);
    expect(titleFor(1500, GAME_STEPS)).toBe(3);
    expect(titleFor(0, TOTAL_STEPS, 3)).toBe(0);
  });
});

const seat = (id: string | null, i: number, place: number): SeatResult => ({ id, bot: null, team: i, place, quit: null, away: false });

describe("puanların saklanması", () => {
  it("toplam, başlangıcın üstünde kazanılanların toplamı; dosyadan geri gelir", () => {
    const file = join(mkdtempSync(join(tmpdir(), "puan-")), "puanlar.json");
    const book = new Ratings({ file });
    for (let i = 0; i < 5; i++) book.settle("satranc", [seat("a", 0, 0), seat("b", 1, 1)]);
    book.settle("dama", [seat("a", 0, 0), seat("b", 1, 1)]);
    book.settle("tavla", [seat("a", 0, 1), seat("b", 1, 0)]);
    const a = book.of("a");
    expect(a.games.satranc!.title).toBe(1);
    expect(a.games.tavla!.points).toBeLessThan(1000);
    expect(a.total).toBe(a.games.satranc!.points + a.games.dama!.points - 2000);
    book.flush();
    expect(new Ratings({ file }).of("a")).toEqual(a);
    expect(readFileSync(file, "utf8")).not.toContain("undefined");
  });
  it("okunamayan dosya silinmez, kenara alınır", () => {
    const dir = mkdtempSync(join(tmpdir(), "puan-"));
    writeFileSync(join(dir, "p.json"), "{bozuk");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(new Ratings({ file: join(dir, "p.json") }).of("a").total).toBe(0);
    log.mockRestore();
    expect(readdirSync(dir)[0]).toMatch(/^p\.json\.bozuk-/);
  });
});

const secret = (n: number) => `a${n.toString(16).padStart(31, "0")}`;

function setup() {
  let n = 0;
  let s = 3;
  const ratings = new Ratings({ file: null });
  const manager = new RoomManager({
    ratings,
    decide: inlineDecider,
    random: () => ((s = (s * 48271) % 2147483647) - 1) / 2147483646,
    token: () => (++n).toString(16).padStart(32, "0"),
    timing: { botMinMs: 5, botMaxMs: 10, trickHoldMs: 20, graceMs: 100, idleMs: 5_000 },
  });
  const lobby = new Lobby({ id: () => "0".repeat(16), acceptsInvite: () => true, broadcastMs: 10, ratings });
  const send = (conn: FakeConn, message: ClientMessage) => manager.message(conn, parseClientMessage(JSON.stringify(message)) as GameClientMessage);
  const say = (conn: FakeConn, message: LobbyClientMessage) => lobby.message(conn, parseClientMessage(JSON.stringify(message)) as LobbyClientMessage);
  const table = (game: ModuleGameKind, people: number, players = people) => {
    const conns = Array.from({ length: people }, () => new FakeConn());
    const rules = defaultRules<Rules>(moduleOf(game).fields);
    send(conns[0]!, { type: "create", v: PROTOCOL_VERSION, game, name: "Ali", rules, players, botLevel: "easy", turnSeconds: 30, player: secret(1) } as ClientMessage);
    const code = conns[0]!.last("welcome")!.code;
    conns.slice(1).forEach((c, i) => send(c, { type: "join", v: PROTOCOL_VERSION, code, name: `K${i}`, player: secret(i + 2) }));
    send(conns[0]!, { type: "start" });
    return conns;
  };
  return { ratings, manager, lobby, send, say, table };
}

describe("odada güç puanı", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("biten parti işlenir: masaya değişim, oyuncuya kendi puanları gider; anahtar kimseye gitmez", () => {
    const { ratings, send, table } = setup();
    const [a, b] = table("dama", 2);
    expect(a!.last("ratings")!.ratings).toEqual({ total: 0, title: 0, games: {} });
    expect(b!.room!.seats[0]).toMatchObject({ rating: { points: 1000, matches: 0, title: 0, total: 0 } });
    expect(b!.room!.changes).toBeUndefined();
    const view = a!.last("table")!.view as { turn: number };
    const loser = view.turn;
    send([a!, b!][loser]!, { type: "move", move: { type: "resign" } });
    const over = () => a!.room!.phase === "over";
    for (let i = 0; i < 20 && !over(); i++) {
      for (const c of [a!, b!]) if (c.last("table")!.wait === "ready") send(c, { type: "ready" });
      vi.advanceTimersByTime(200);
      const t = a!.last("table")!;
      if (t.wait === "turn" && t.pending.includes(loser)) send([a!, b!][loser]!, { type: "move", move: { type: "resign" } });
      else if (t.wait === "turn") break;
    }
    expect(a!.room!.phase).toBe("over");
    const changes = a!.room!.changes!;
    expect(changes[1 - loser]!.delta).toBe(40);
    expect(changes[loser]!.delta).toBe(-40);
    expect([a!, b!][1 - loser]!.last("ratings")!.ratings.games.dama).toEqual({ points: 1040, matches: 1, title: 0 });
    expect(ratings.of(playerId(secret(1))).games.dama!.matches).toBe(1);
    expect(JSON.stringify([...a!.messages, ...b!.messages])).not.toContain(secret(1));
    // Rövanş başlayınca eski değişim kalkar.
    send(a!, { type: "rematch" });
    send(b!, { type: "rematch" });
    vi.advanceTimersByTime(3_000);
    expect(a!.room!.phase).toBe("playing");
    expect(a!.room!.changes).toBeUndefined();
  });

  it("kaçan yenilir: öbürü de kalkınca hemen işlenir", () => {
    const { ratings, send, table } = setup();
    const [a, b] = table("satranc", 2);
    send(a!, { type: "leave" });
    expect(ratings.of(playerId(secret(1))).games).toEqual({});
    send(b!, { type: "leave" });
    expect(ratings.of(playerId(secret(1))).games.satranc!.points).toBe(960);
    expect(ratings.of(playerId(secret(2))).games.satranc!.points).toBe(1040);
  });

  it("kaçandan sonra kalanın bağlantısı da giderse oda kapanınca bir kez işlenir", () => {
    const { ratings, manager, send, table } = setup();
    const [a, b] = table("satranc", 2);
    send(a!, { type: "leave" });
    manager.disconnect(b!);
    vi.advanceTimersByTime(10_000);
    expect(manager.roomCount).toBe(0);
    expect(ratings.of(playerId(secret(2))).games.satranc).toEqual({ points: 1040, matches: 1, title: 0 });
  });

  it("kimse kalkmadan kapanan parti ve yalnız botlara karşı oyun sayılmaz", () => {
    const { ratings, manager, send, table } = setup();
    const [a, b] = table("satranc", 2);
    manager.disconnect(a!);
    manager.disconnect(b!);
    vi.advanceTimersByTime(10_000);
    const [c] = table("okey", 1, 4);
    send(c!, { type: "leave" });
    expect(ratings.of(playerId(secret(1))).games).toEqual({});
  });

  it("lobi: listede unvan ve toplam, puan değişince kendisine yeni puanlar", () => {
    const { ratings, say } = setup();
    const [a, b] = [new FakeConn(), new FakeConn()];
    say(a, { type: "hello", v: PROTOCOL_VERSION, secret: secret(1), name: "Ali", status: "idle" });
    say(b, { type: "hello", v: PROTOCOL_VERSION, secret: secret(2), name: "Can", status: "idle" });
    say(b, { type: "watch", on: true });
    for (let i = 0; i < 5; i++) for (const kind of ["satranc", "dama"] as const) ratings.settle(kind, [seat(playerId(secret(1)), 0, 0), seat("z", 1, 1)]);
    vi.advanceTimersByTime(50);
    const mine = a.last("ratings")!.ratings;
    expect(mine.total).toBeGreaterThan(200);
    expect(b.last("lobbyPlayers")!.players[0]).toMatchObject({ total: mine.total, title: 1 });
  });

  it("taşıma kodu: bir kez geçer, süresi dolar, başkasının anahtarı istenemez, tahmin sınırlı", () => {
    const { say } = setup();
    const [a, b] = [new FakeConn(), new FakeConn()];
    say(a, { type: "hello", v: PROTOCOL_VERSION, secret: secret(1), name: "Ali", status: "idle" });
    say(b, { type: "hello", v: PROTOCOL_VERSION, secret: secret(2), name: null, status: "idle" });
    say(b, { type: "carry", secret: secret(1) });
    expect(b.last("carryCode")).toBeUndefined();
    say(a, { type: "carry", secret: secret(1) });
    const { code } = a.last("carryCode")!;
    say(b, { type: "claim", code });
    expect(b.last("claimed")!.secret).toBe(secret(1));
    say(b, { type: "claim", code });
    expect(b.last("claimFailed")!.reason).toBe("notFound");
    say(a, { type: "carry", secret: secret(1) });
    vi.advanceTimersByTime(11 * 60_000);
    say(b, { type: "claim", code: a.last("carryCode")!.code });
    expect(b.messages.filter((m) => m.type === "claimed")).toHaveLength(1);
    for (let i = 0; i < MAX_WRONG_CARRY; i++) say(b, { type: "claim", code: "00000000" });
    say(a, { type: "carry", secret: secret(1) });
    say(b, { type: "claim", code: a.last("carryCode")!.code });
    expect(b.last("claimFailed")!.reason).toBe("tooMany");
  });
});
