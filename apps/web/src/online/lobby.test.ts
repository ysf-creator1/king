import { CLASSIC_RULES } from "@king/engine";
import type { LobbyClientMessage, LobbyPlayer, ServerMessage } from "@king/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memorySlot } from "../game/saveSlot";
import { createGameStore } from "../game/store";
import { createLobbyStore, displayName } from "./lobby";
import { acceptInvite, acceptLeavesGame, attachLobby, inviteToTable, isPlaying, type LobbyEnvironment } from "./lobbyLink";
import { createOnlineStore, type SocketLike } from "./store";

class FakeSocket implements SocketLike {
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: Record<string, unknown>[] = [];
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(data: string) {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }
  close() {
    this.readyState = 3;
  }
  accept() {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }
  receive(message: ServerMessage) {
    this.onmessage?.(new MessageEvent("message", { data: JSON.stringify(message) }));
  }
  drop() {
    this.readyState = 3;
    this.onclose?.(new CloseEvent("close"));
  }
  of<T extends string>(type: T) {
    return this.sent.filter((m) => m.type === type) as Extract<LobbyClientMessage, { type: T }>[];
  }
}

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => [...map.keys()][i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, v),
  };
}

const player = (id: string, patch: Partial<LobbyPlayer> = {}): LobbyPlayer => ({ id: id.padStart(16, "0"), code: "12345", name: null, status: "idle", ...patch });

function lobbySetup(storage = memoryStorage()) {
  const lobby = createLobbyStore({
    url: "ws://test/ws",
    createSocket: (url) => new FakeSocket(url),
    storage,
    retryDelays: [100],
    randomBytes: (n) => new Uint8Array(n).fill(7),
  });
  return { lobby, storage, socket: () => FakeSocket.all.at(-1)! };
}

function welcome(socket: FakeSocket, me = player("a", { code: "48213" })) {
  socket.accept();
  socket.receive({ type: "lobbyWelcome", me });
  socket.receive({ type: "lobbyCount", count: 3 });
}

beforeEach(() => {
  FakeSocket.all = [];
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("lobi deposu", () => {
  it("bağlanınca anahtar ve profille 'hello' gönderir; anahtar cihazda kalır", () => {
    const { lobby, storage, socket } = lobbySetup();
    lobby.getState().start({ name: "Ali", status: "idle" });
    socket().accept();
    const hello = socket().of("hello")[0]!;
    expect(hello).toMatchObject({ name: "Ali", status: "idle", secret: "07".repeat(16) });
    expect(storage.getItem("king.lobby.secret")).toBe("07".repeat(16));
    socket().receive({ type: "lobbyWelcome", me: player("a") });
    expect(lobby.getState().status).toBe("on");
  });

  it("taşıma kodu: doğru kodla gelen anahtar saklanır ve o kimlikle yeniden bağlanılır", () => {
    const { lobby, storage, socket } = lobbySetup();
    lobby.getState().start({ name: "Ali", status: "idle" });
    welcome(socket());
    lobby.getState().askCarry();
    expect(socket().of("carry")[0]).toEqual({ type: "carry", secret: "07".repeat(16) });
    socket().receive({ type: "carryCode", code: "12345678", ttlMs: 1000 });
    expect(lobby.getState().carry?.code).toBe("12345678");
    lobby.getState().claimCode("87654321");
    socket().receive({ type: "claimFailed", reason: "notFound" });
    expect(lobby.getState().claim).toBe("notFound");
    lobby.getState().claimCode("87654321");
    socket().receive({ type: "claimed", secret: "ab".repeat(16) });
    expect(storage.getItem("king.lobby.secret")).toBe("ab".repeat(16));
    socket().accept();
    expect(socket().of("hello")[0]).toMatchObject({ secret: "ab".repeat(16) });
    expect(lobby.getState().claim).toBe("done");
  });

  it("ad yoksa 'Oyuncu-kod' gösterilir", () => {
    expect(displayName({ name: null, code: "48213" }, "Oyuncu")).toBe("Oyuncu-48213");
    expect(displayName({ name: "Ali", code: "48213" }, "Oyuncu")).toBe("Ali");
  });

  it("sayı ve (izlerken) liste; izleme bırakılınca liste silinir", () => {
    const { lobby, socket } = lobbySetup();
    lobby.getState().start({ name: null, status: "idle" });
    welcome(socket());
    expect(lobby.getState().count).toBe(3);
    lobby.getState().watch(true);
    expect(socket().of("watch").at(-1)).toEqual({ type: "watch", on: true });
    socket().receive({ type: "lobbyPlayers", count: 3, players: [player("b"), player("c")] });
    expect(lobby.getState().players).toHaveLength(2);
    lobby.getState().watch(false);
    expect(lobby.getState().players).toBeNull();
  });

  it("gelen teklif listeye girer, süresi dolunca ya da yanıtlanınca kalkar", () => {
    const { lobby, socket } = lobbySetup();
    lobby.getState().start({ name: null, status: "idle" });
    welcome(socket());
    const invite = { id: "1".repeat(16), from: player("b", { name: "Banu" }), game: "king" as const, room: "123456", ttlMs: 1000 };
    socket().receive({ type: "invited", invite });
    expect(lobby.getState().incoming.map((i) => i.invite.id)).toEqual([invite.id]);
    vi.advanceTimersByTime(1001);
    expect(lobby.getState().incoming).toEqual([]);

    socket().receive({ type: "invited", invite: { ...invite, id: "2".repeat(16) } });
    lobby.getState().reply("2".repeat(16), false);
    expect(socket().of("inviteReply").at(-1)).toEqual({ type: "inviteReply", invite: "2".repeat(16), accept: false });
    expect(lobby.getState().incoming).toEqual([]);

    socket().receive({ type: "invited", invite: { ...invite, id: "3".repeat(16) } });
    socket().receive({ type: "inviteGone", invite: "3".repeat(16) });
    expect(lobby.getState().incoming).toEqual([]);
  });

  it("gönderilen teklif: gönderiliyor → bekleniyor → sonuç; hata en eski gönderilene yazılır", () => {
    const { lobby, socket } = lobbySetup();
    lobby.getState().start({ name: null, status: "lobby" });
    welcome(socket());
    const b = player("b");
    const c = player("c");
    lobby.getState().invite(b, { code: "123456", token: "ab".repeat(16), game: "king" });
    expect(socket().of("invite").at(-1)).toEqual({ type: "invite", to: b.id, game: "king", room: "123456", token: "ab".repeat(16) });
    expect(lobby.getState().outgoing[0]!.state).toBe("sending");
    socket().receive({ type: "inviteSent", invite: "9".repeat(16), to: b });
    expect(lobby.getState().outgoing[0]).toMatchObject({ id: "9".repeat(16), state: "pending" });
    socket().receive({ type: "inviteResult", invite: "9".repeat(16), to: b.id, result: "declined" });
    expect(lobby.getState().outgoing[0]!.state).toBe("declined");

    lobby.getState().invite(c, { code: "123456", token: "ab".repeat(16), game: "king" });
    socket().receive({ type: "error", code: "busy" });
    expect(lobby.getState().outgoing.find((o) => o.to.id === c.id)!.state).toBe("busy");
  });

  it("görülen davet bir kez işaretlenir; kopunca süren davetler yeniden bildirilir", () => {
    const { lobby, socket } = lobbySetup();
    lobby.getState().start({ name: null, status: "lobby" });
    welcome(socket());
    const b = player("b");
    const invite = { id: "1".repeat(16), from: b, game: "king" as const, room: "123456", ttlMs: 60_000 };
    socket().receive({ type: "invited", invite });
    lobby.getState().markSeen([invite.id]);
    lobby.getState().markSeen([invite.id]);
    expect(lobby.getState().seen).toEqual([invite.id]);
    lobby.getState().invite(b, { code: "123456", token: "ab".repeat(16), game: "king" });
    socket().receive({ type: "inviteSent", invite: "9".repeat(16), to: b });

    socket().drop();
    expect(lobby.getState().incoming).toEqual([]);
    expect(lobby.getState().outgoing[0]!.state).toBe("gone");
    vi.advanceTimersByTime(100);
    welcome(socket());
    socket().receive({ type: "invited", invite: { ...invite, ttlMs: 50_000 } });
    socket().receive({ type: "inviteSent", invite: "9".repeat(16), to: b });
    expect(lobby.getState().incoming).toHaveLength(1);
    expect(lobby.getState().seen).toEqual([invite.id]); // kart yeniden açılmaz
    expect(lobby.getState().outgoing[0]!.state).toBe("pending");
  });

  it("koparsa yeniden bağlanır; 'replaced' gelince bırakır", () => {
    const { lobby, socket } = lobbySetup();
    lobby.getState().start({ name: null, status: "idle" });
    welcome(socket());
    socket().drop();
    expect(lobby.getState()).toMatchObject({ status: "connecting", count: null });
    vi.advanceTimersByTime(100);
    expect(FakeSocket.all).toHaveLength(2);
    welcome(socket());
    socket().receive({ type: "closed", reason: "replaced" });
    expect(lobby.getState()).toMatchObject({ status: "off", problem: "replaced" });
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.all).toHaveLength(2);
  });

  it("'replaced' sonrası resume bağlantıyı bu sekmeye geri alır; başka durumda bir şey yapmaz", () => {
    const { lobby, socket } = lobbySetup();
    lobby.getState().resume();
    expect(FakeSocket.all).toHaveLength(0);
    lobby.getState().start({ name: "Ali", status: "idle" });
    welcome(socket());
    lobby.getState().resume();
    expect(FakeSocket.all).toHaveLength(1);
    socket().receive({ type: "closed", reason: "replaced" });
    lobby.getState().resume();
    expect(FakeSocket.all).toHaveLength(2);
    expect(lobby.getState().status).toBe("connecting");
    socket().accept();
    expect(socket().of("hello")[0]).toMatchObject({ name: "Ali", status: "idle" });
    welcome(socket());
    expect(lobby.getState()).toMatchObject({ status: "on", problem: null });
  });
});

describe("lobi bağlantısı (uygulama)", () => {
  function app(online = true) {
    const storage = memoryStorage();
    const game = createGameStore({ coach: () => null, slot: memorySlot(), settings: { showOnline: true } });
    const onlineStore = createOnlineStore({ url: "ws://test/ws", createSocket: (url) => new FakeSocket(url), storage });
    const { lobby } = lobbySetup(storage);
    let listener: () => void = () => {};
    let focusListener: () => void = () => {};
    const net = { online };
    const env: LobbyEnvironment = {
      isOnline: () => net.online,
      onNetworkChange(l) {
        listener = l;
        return () => {};
      },
      onFocus(l) {
        focusListener = l;
        return () => {};
      },
    };
    const detach = attachLobby(game, onlineStore, lobby, env);
    return { game, online: onlineStore, lobby, net, fire: () => listener(), focus: () => focusListener(), detach };
  }

  it("bağlantı başka sekmeye geçince sekme öne gelince geri alınır; 'Çevrimiçi görün' kapalıyken alınmaz", () => {
    const a = app();
    welcome(FakeSocket.all[0]!);
    a.focus();
    expect(FakeSocket.all).toHaveLength(1);
    FakeSocket.all[0]!.receive({ type: "closed", reason: "replaced" });
    expect(a.lobby.getState()).toMatchObject({ status: "off", problem: "replaced" });
    a.focus();
    expect(FakeSocket.all).toHaveLength(2);
    welcome(FakeSocket.all[1]!);
    FakeSocket.all[1]!.receive({ type: "closed", reason: "replaced" });
    a.game.getState().updateSettings({ showOnline: false });
    expect(a.lobby.getState()).toMatchObject({ status: "off", problem: null });
    a.focus();
    expect(FakeSocket.all).toHaveLength(2);
    a.detach();
  });

  it("internet yokken bağlanmaz; gelince bağlanır; 'Çevrimiçi görün' kapanınca kapanır", () => {
    const a = app(false);
    expect(FakeSocket.all).toHaveLength(0);
    a.net.online = true;
    a.fire();
    expect(FakeSocket.all).toHaveLength(1);
    expect(a.lobby.getState().status).toBe("connecting");
    a.game.getState().updateSettings({ showOnline: false });
    expect(a.lobby.getState().status).toBe("off");
    a.detach();
  });

  it("odada değilken teklif: oda kurulur, lobiye girilince teklif o odaya gider", () => {
    const a = app();
    const lobbySocket = FakeSocket.all[0]!;
    welcome(lobbySocket);
    const target = player("b");
    inviteToTable(target, { game: "king", rules: CLASSIC_RULES }, a.game, a.online, a.lobby);
    expect(a.game.getState().screen).toBe("online");
    const roomSocket = FakeSocket.all.at(-1)!;
    roomSocket.accept();
    expect(roomSocket.of("create" as never)).toHaveLength(1);
    expect((roomSocket.sent[0] as { name: string }).name).toBe("Oyuncu-48213");
    roomSocket.receive({ type: "welcome", code: "654321", seat: 0, token: "cd".repeat(16) });
    expect(lobbySocket.of("invite")).toHaveLength(0);
    roomSocket.receive({
      type: "room",
      room: {
        game: "king",
        code: "654321",
        phase: "lobby",
        host: 0,
        seats: [{ kind: "human", name: "Oyuncu-48213", connected: true, away: false }, { kind: "empty" }, { kind: "empty" }, { kind: "empty" }],
        rules: CLASSIC_RULES,
        botLevel: "medium",
        turnSeconds: 30,
      },
    });
    expect(lobbySocket.of("invite")).toEqual([{ type: "invite", to: target.id, game: "king", room: "654321", token: "cd".repeat(16) }]);
    // Durum lobiye geçti.
    expect(lobbySocket.of("profile").at(-1)).toMatchObject({ status: "lobby" });
    a.detach();
  });

  it("bilgisayara karşı oynarken durum 'meşgul'; daveti kabul edince oyun kayıtlı kalır", () => {
    const a = app();
    const lobbySocket = FakeSocket.all[0]!;
    welcome(lobbySocket);
    a.game.getState().startGame({ selectionMode: "secmeli", levels: ["easy", "easy", "easy"] });
    expect(a.game.getState().session).not.toBeNull();
    expect(lobbySocket.of("profile").at(-1)).toMatchObject({ status: "playing" });
    expect(isPlaying(a.game.getState(), a.online.getState())).toBe(true);
    expect(acceptLeavesGame(a.online)).toBe(false);

    const invite = { id: "1".repeat(16), from: player("b"), game: "king" as const, room: "111222", ttlMs: 30_000 };
    acceptInvite(invite, a.game, a.online, a.lobby);
    expect(a.game.getState()).toMatchObject({ session: null, screen: "online" });
    expect(a.game.getState().saved).not.toBeNull();
    expect(lobbySocket.of("profile").at(-1)).toMatchObject({ status: "idle" });
    a.detach();
  });

  it("teklif kabulü: davet edilen odaya katılınır", () => {
    const a = app();
    welcome(FakeSocket.all[0]!);
    a.online.getState().setName("Ece");
    const invite = { id: "1".repeat(16), from: player("b"), game: "king" as const, room: "111222", ttlMs: 30_000 };
    acceptInvite(invite, a.game, a.online, a.lobby);
    expect(a.game.getState().screen).toBe("online");
    const roomSocket = FakeSocket.all.at(-1)!;
    roomSocket.accept();
    expect(roomSocket.sent[0]).toMatchObject({ type: "join", code: "111222", name: "Ece" });
    expect(FakeSocket.all[0]!.of("inviteReply")).toEqual([{ type: "inviteReply", invite: invite.id, accept: true }]);
    a.detach();
  });
});
