import { MAX_OUTGOING_INVITES, PROTOCOL_VERSION, parseClientMessage, type LobbyClientMessage, type ServerMessage } from "@king/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Lobby, playerCode } from "../src/lobby.js";
import { FakeConn } from "./helpers.js";

const secret = (n: number) => n.toString(16).padStart(32, "0");
let idCounter = 0;

function setup(accepts: (room: string, token: string) => boolean = () => true) {
  const lobby = new Lobby({ id: () => (++idCounter).toString(16).padStart(16, "0"), acceptsInvite: accepts, inviteTtlMs: 1_000, goneGraceMs: 300, broadcastMs: 100 });
  const join = (n: number, name: string | null = null) => {
    const conn = new FakeConn();
    send(lobby, conn, { type: "hello", v: PROTOCOL_VERSION, secret: secret(n), name, status: "idle" });
    return conn;
  };
  return { lobby, join };
}

/** Mesaj ağdan geliyormuş gibi şema denetiminden geçer. */
function send(lobby: Lobby, conn: FakeConn, message: LobbyClientMessage): void {
  const parsed = parseClientMessage(JSON.stringify(message));
  if (parsed === null) throw new Error(`Geçersiz mesaj: ${JSON.stringify(message)}`);
  lobby.message(conn, parsed as LobbyClientMessage);
}

const me = (c: FakeConn) => c.last("lobbyWelcome")!.me;
const errors = (c: FakeConn) => c.messages.filter((m): m is Extract<ServerMessage, { type: "error" }> => m.type === "error").map((m) => m.code);
const TOKEN = "ab".repeat(16);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("lobi", () => {
  it("oyuncu kodu anahtardan türetilir: aynı anahtar aynı kod, 5 hane", () => {
    expect(playerCode(secret(1))).toBe(playerCode(secret(1)));
    expect(playerCode(secret(1))).not.toBe(playerCode(secret(2)));
    expect(playerCode(secret(7))).toMatch(/^\d{5}$/);
  });

  it("gelen herkes sayıyı görür; izleyen listeyi alır (kendisi hariç), ayrılınca güncellenir", async () => {
    const { lobby, join } = setup();
    const a = join(1, "Ali");
    const b = join(2);
    expect(me(a)).toMatchObject({ name: "Ali", code: playerCode(secret(1)), status: "idle" });
    expect(me(b).name).toBeNull();
    await vi.advanceTimersByTimeAsync(150);
    expect(a.last("lobbyCount")!.count).toBe(2);

    send(lobby, a, { type: "watch", on: true });
    const list = a.last("lobbyPlayers")!;
    expect(list.count).toBe(2);
    expect(list.players.map((p) => p.code)).toEqual([playerCode(secret(2))]);

    lobby.disconnect(b);
    await vi.advanceTimersByTimeAsync(150);
    expect(a.last("lobbyPlayers")!.players).toEqual([]);
    expect(lobby.count).toBe(1);
  });

  it("aynı cihaz ikinci kez bağlanınca eskisi düşer (listede bir kez)", () => {
    const { lobby, join } = setup();
    const first = join(1);
    join(1);
    expect(first.closed).toBe(true);
    expect(first.last("closed")?.reason).toBe("replaced");
    expect(lobby.count).toBe(1);
  });

  it("teklif: iletilir, kabul edilince gönderene sonuç gider", () => {
    const { lobby, join } = setup();
    const a = join(1, "Ali");
    const b = join(2);
    send(lobby, a, { type: "invite", to: me(b).id, game: "king", room: "123456", token: TOKEN });
    const sent = a.last("inviteSent")!;
    const got = b.last("invited")!.invite;
    expect(got).toMatchObject({ id: sent.invite, game: "king", room: "123456", from: { name: "Ali" } });
    send(lobby, b, { type: "inviteReply", invite: got.id, accept: true });
    expect(a.last("inviteResult")).toMatchObject({ invite: sent.invite, to: me(b).id, result: "accepted" });
    // Yanıtlanmış teklif yeniden yanıtlanamaz.
    send(lobby, b, { type: "inviteReply", invite: got.id, accept: false });
    expect(errors(b)).toEqual(["notFound"]);
  });

  it("ret, süre dolması, gönderenin vazgeçmesi ve ayrılma", async () => {
    const { lobby, join } = setup();
    const a = join(1);
    const b = join(2);
    const invite = () => {
      send(lobby, a, { type: "invite", to: me(b).id, game: "king", room: "123456", token: TOKEN });
      return a.last("inviteSent")!.invite;
    };

    let id = invite();
    send(lobby, b, { type: "inviteReply", invite: id, accept: false });
    expect(a.last("inviteResult")!.result).toBe("declined");

    id = invite();
    await vi.advanceTimersByTimeAsync(1_100);
    expect(a.last("inviteResult")).toMatchObject({ invite: id, result: "expired" });
    expect(b.last("inviteGone")!.invite).toBe(id);

    id = invite();
    send(lobby, a, { type: "inviteCancel", invite: id });
    expect(a.last("inviteResult")).toMatchObject({ invite: id, result: "cancelled" });
    expect(b.last("inviteGone")!.invite).toBe(id);

    id = invite();
    lobby.disconnect(b);
    expect(a.last("inviteResult")).toMatchObject({ result: "cancelled" }); // dönmesi beklenir
    await vi.advanceTimersByTimeAsync(400);
    expect(a.last("inviteResult")).toMatchObject({ invite: id, result: "gone" });
  });

  it("geçersiz teklifler: oda doğrulanamaz, kendine, aynı kişiye iki kez, en çok 8", () => {
    let ok = false;
    const { lobby, join } = setup(() => ok);
    const a = join(1);
    const others = Array.from({ length: MAX_OUTGOING_INVITES + 1 }, (_, i) => join(i + 2));
    const to = (c: FakeConn) => ({ type: "invite", to: me(c).id, game: "king", room: "123456", token: TOKEN }) as const;

    send(lobby, a, to(others[0]!));
    expect(errors(a)).toEqual(["notAllowed"]);
    ok = true;
    send(lobby, a, to(a));
    expect(errors(a).at(-1)).toBe("notFound");

    send(lobby, a, to(others[0]!));
    send(lobby, a, to(others[0]!));
    expect(errors(a).at(-1)).toBe("busy");
    for (const other of others.slice(1)) send(lobby, a, to(other));
    expect(a.messages.filter((m) => m.type === "inviteSent")).toHaveLength(MAX_OUTGOING_INVITES);
    expect(errors(a).at(-1)).toBe("notAllowed");
  });

  it("meşgul oyuncuya davet gider ve oyuna oturunca düşmez; hello olmadan lobi mesajı reddedilir", () => {
    const { lobby, join } = setup();
    const a = join(1);
    const b = join(2);
    send(lobby, b, { type: "profile", name: "Banu", status: "playing" });
    send(lobby, a, { type: "invite", to: me(b).id, game: "king", room: "123456", token: TOKEN });
    expect(a.last("inviteSent")!.to.status).toBe("playing");
    send(lobby, b, { type: "profile", name: "Banu", status: "playing" });
    expect(a.last("inviteResult")).toBeUndefined();
    send(lobby, b, { type: "inviteReply", invite: b.last("invited")!.invite.id, accept: true });
    expect(a.last("inviteResult")!.result).toBe("accepted");

    const stranger = new FakeConn();
    send(lobby, stranger, { type: "watch", on: true });
    expect(errors(stranger)).toEqual(["notInRoom"]);
  });

  it("bağlantısı kopan taraf dönünce davet yeniden bildirilir, kalan süresi azalmıştır", async () => {
    const { lobby, join } = setup();
    const a = join(1, "Ali");
    const b = join(2);
    send(lobby, a, { type: "invite", to: me(b).id, game: "king", room: "123456", token: TOKEN });
    const { id } = b.last("invited")!.invite;
    lobby.disconnect(b);
    await vi.advanceTimersByTimeAsync(200);
    const again = join(2);
    expect(me(again).id).toBe(me(b).id);
    expect(again.last("invited")!.invite).toMatchObject({ id, ttlMs: 800 });
    await vi.advanceTimersByTimeAsync(400);
    expect(a.last("inviteResult")).toBeUndefined();

    lobby.disconnect(a);
    const aliAgain = join(1, "Ali");
    expect(aliAgain.last("inviteSent")).toMatchObject({ invite: id, to: { id: me(b).id } });
    send(lobby, again, { type: "inviteReply", invite: id, accept: true });
    expect(aliAgain.last("inviteResult")!.result).toBe("accepted");
  });

  it("oda kapanınca ya da oyun başlayınca o odanın davetleri düşer", () => {
    const { lobby, join } = setup();
    const a = join(1);
    const b = join(2);
    const c = join(3);
    send(lobby, a, { type: "invite", to: me(b).id, game: "king", room: "111111", token: TOKEN });
    send(lobby, a, { type: "invite", to: me(c).id, game: "king", room: "222222", token: TOKEN });
    lobby.dropRoom("111111");
    expect(a.last("inviteResult")).toMatchObject({ to: me(b).id, result: "cancelled" });
    expect(b.last("inviteGone")).toBeDefined();
    expect(c.last("inviteGone")).toBeUndefined();
  });

  it("şema: bozuk anahtar, kimlik ve oyun türü okunmaz; ad temizlenir", () => {
    expect(parseClientMessage(JSON.stringify({ type: "hello", v: 1, secret: "xyz", name: null, status: "idle" }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: "hello", v: 1, secret: secret(1), name: null, status: "away" }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: "invite", to: "nope", game: "king", room: "123456", token: TOKEN }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: "invite", to: "0".repeat(16), game: "chess", room: "123456", token: TOKEN }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: "hello", v: 1, secret: secret(1), name: "  A\u0000li  ", status: "idle", extra: 1 }))).toEqual({
      type: "hello",
      v: 1,
      secret: secret(1),
      name: "Ali",
      status: "idle",
    });
  });
});
