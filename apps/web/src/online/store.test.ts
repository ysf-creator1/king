import { CLASSIC_RULES, createGame, viewFor, type GameEvent, type PlayerView, type Seat } from "@king/engine";
import { GAME_VERSIONS, PROTOCOL_VERSION, type ClientMessage, type RoomInfo, type ServerMessage } from "@king/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createOnlineStore, type SocketLike } from "./store";

class FakeSocket implements SocketLike {
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: ClientMessage[] = [];
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;

  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(data: string) {
    this.sent.push(JSON.parse(data) as ClientMessage);
  }
  close() {
    this.readyState = 3;
  }
  /** Sunucu bağlantıyı kabul etti. */
  accept() {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }
  receive(message: ServerMessage) {
    this.onmessage?.(new MessageEvent("message", { data: JSON.stringify(message) }));
  }
  /** Ağ koptu. */
  drop() {
    this.readyState = 3;
    this.onclose?.(new CloseEvent("close"));
  }
}

const TOKEN = "ab".repeat(16);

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

function setup(storage = memoryStorage()) {
  const store = createOnlineStore({
    url: "ws://test/ws",
    createSocket: (url) => new FakeSocket(url),
    storage,
    trickHoldMs: () => 1000,
    retryDelays: [100, 200],
  });
  return { store, storage, socket: () => FakeSocket.all.at(-1)! };
}

const room = (patch: Partial<RoomInfo> = {}): RoomInfo => ({
  game: "king",
  code: "123456",
  phase: "playing",
  host: 0,
  seats: [
    { kind: "human", name: "A", connected: true, away: false },
    { kind: "bot", level: "easy" },
    { kind: "human", name: "Ben", connected: true, away: false },
    { kind: "bot", level: "easy" },
  ],
  rules: CLASSIC_RULES,
  botLevel: "easy",
  turnSeconds: 30,
  ...patch,
}) as RoomInfo;

function gameMessage(view: PlayerView, events: GameEvent[] = [], pending: Seat[] = [], timerMs: number | null = null): ServerMessage {
  return { type: "game", view, events, pending, wait: "turn", timerMs };
}

beforeEach(() => {
  FakeSocket.all = [];
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("çevrimiçi depo", () => {
  it("sunucu adresi yoksa bağlanmaz", () => {
    const store = createOnlineStore({ url: null, createSocket: (u) => new FakeSocket(u), storage: memoryStorage() });
    expect(store.getState().problem).toBe("noServer");
    store.getState().join("123456", "A");
    expect(FakeSocket.all).toEqual([]);
  });

  it("odaya katılır, adı ve koltuk jetonunu saklar", () => {
    const { store, storage, socket } = setup();
    store.getState().join("123456", "Ben");
    expect(store.getState().status).toBe("connecting");
    socket().accept();
    expect(socket().sent).toEqual([{ type: "join", v: PROTOCOL_VERSION, gv: GAME_VERSIONS, code: "123456", name: "Ben", player: expect.stringMatching(/^[0-9a-f]{32}$/) as string }]);
    socket().receive({ type: "welcome", code: "123456", seat: 2, token: TOKEN });
    expect(store.getState().status).toBe("online");
    expect(store.getState().session).toEqual({ code: "123456", seat: 2, token: TOKEN });
    expect(JSON.parse(storage.getItem("king.online")!)).toMatchObject({ code: "123456", token: TOKEN, seat: 2, name: "Ben" });
    expect(storage.getItem("king.online.name")).toBe("Ben");
  });

  it("sesli mesaj gönderir, geleni sıra numarasıyla tutar; sınır hatası oturumu bozmaz", () => {
    const { store, socket } = setup();
    // Odada değilken gelen ses yok sayılır.
    store.getState().join("123456", "Ben");
    socket().accept();
    socket().receive({ type: "voice", seat: 1, audio: "AAAA", mime: "audio/mp4", ms: 800 });
    expect(store.getState().voiceIn).toBeNull();
    socket().receive({ type: "welcome", code: "123456", seat: 2, token: TOKEN });
    store.getState().sendVoice("QUJD", "audio/webm;codecs=opus", 1200);
    expect(socket().sent.at(-1)).toEqual({ type: "voice", audio: "QUJD", mime: "audio/webm;codecs=opus", ms: 1200 });
    socket().receive({ type: "voice", seat: 1, audio: "AAAA", mime: "audio/mp4", ms: 800 });
    const first = store.getState().voiceIn!;
    expect(first).toMatchObject({ seat: 1, audio: "AAAA", ms: 800 });
    socket().receive({ type: "voice", seat: 3, audio: "BBBB", mime: "audio/mp4", ms: 900 });
    expect(store.getState().voiceIn!.id).toBeGreaterThan(first.id);
    socket().receive({ type: "error", code: "voiceLimited" });
    expect(store.getState().voiceRejected).toBe(1);
    expect(store.getState().status).toBe("online");
    expect(store.getState().problem).toBeNull();
    store.getState().leave();
    expect(store.getState().voiceIn).toBeNull();
  });

  it("görüşü döndürür: oyuncu hep 0. koltukta", () => {
    const { store, socket } = setup();
    store.getState().join("123456", "Ben");
    socket().accept();
    socket().receive({ type: "welcome", code: "123456", seat: 2, token: TOKEN });
    socket().receive({ type: "room", room: room() });
    const { state } = createGame(CLASSIC_RULES, { seed: 4 });
    const view = viewFor(state, 2);
    socket().receive(gameMessage(view, [], [2, 3], 15_000));
    const game = store.getState().game!;
    expect(game.view.seat).toBe(0);
    expect(game.view.hand).toEqual(view.hand);
    expect(game.pending).toEqual([0, 1]);
    expect(game.view.selector).toBe((view.selector + 2) % 4);
    expect(game.deadline).toBe(Date.now() + 15_000);
  });

  it("tamamlanan eli bir süre yerde tutar ve puan değişimini gösterir", () => {
    const { store, socket } = setup();
    store.getState().join("123456", "Ben");
    socket().accept();
    socket().receive({ type: "welcome", code: "123456", seat: 1, token: TOKEN });
    const { state } = createGame(CLASSIC_RULES, { seed: 4 });
    const view = viewFor(state, 1);
    socket().receive(gameMessage(view));
    const plays = [
      { seat: 1 as Seat, card: "H2" as const },
      { seat: 2 as Seat, card: "H5" as const },
      { seat: 3 as Seat, card: "H9" as const },
      { seat: 0 as Seat, card: "H3" as const },
    ];
    const after: PlayerView = { ...view, handScores: [0, 0, 0, -30] };
    socket().receive(gameMessage(after, [{ type: "trickWon", seat: 3, trickIndex: 0, plays }]));
    const held = store.getState().heldTrick!;
    expect(held.winner).toBe(2);
    expect(held.plays.map((p) => p.seat)).toEqual([0, 1, 2, 3]);
    expect(store.getState().flash!.deltas).toEqual([0, 0, -30, 0]);
    vi.advanceTimersByTime(1000);
    expect(store.getState().heldTrick).toBeNull();
  });

  it("bağlantı koparsa yeniden bağlanır ve jetonla aynı koltuğa döner", () => {
    const { store, socket } = setup();
    store.getState().join("123456", "Ben");
    socket().accept();
    socket().receive({ type: "welcome", code: "123456", seat: 2, token: TOKEN });
    socket().receive({ type: "room", room: room() });
    const first = socket();
    first.drop();
    expect(store.getState().status).toBe("reconnecting");
    // Oda ve görüş ekranda kalır.
    expect(store.getState().room).not.toBeNull();
    vi.advanceTimersByTime(100);
    const second = socket();
    expect(second).not.toBe(first);
    second.drop();
    vi.advanceTimersByTime(150);
    expect(FakeSocket.all.length).toBe(2);
    vi.advanceTimersByTime(60);
    const third = socket();
    third.accept();
    expect(third.sent).toEqual([{ type: "resume", v: PROTOCOL_VERSION, gv: GAME_VERSIONS, code: "123456", token: TOKEN }]);
    third.receive({ type: "welcome", code: "123456", seat: 2, token: TOKEN });
    expect(store.getState().status).toBe("online");
  });

  it("kayıtlı odaya uygulama yeniden açılınca dönülür", () => {
    const storage = memoryStorage();
    const first = setup(storage);
    first.store.getState().create({ game: "king", name: "Kurucu", rules: CLASSIC_RULES, botLevel: "hard", turnSeconds: 0 });
    first.socket().accept();
    expect(first.socket().sent[0]).toMatchObject({ type: "create", botLevel: "hard", turnSeconds: 0, name: "Kurucu" });
    first.socket().receive({ type: "welcome", code: "654321", seat: 0, token: TOKEN });

    const again = setup(storage);
    expect(again.store.getState().saved).toMatchObject({ code: "654321", seat: 0, name: "Kurucu" });
    expect(again.store.getState().name).toBe("Kurucu");
    again.store.getState().resume();
    again.socket().accept();
    expect(again.socket().sent).toEqual([{ type: "resume", v: PROTOCOL_VERSION, gv: GAME_VERSIONS, code: "654321", token: TOKEN }]);
  });

  it("geçersiz jetonda kaydı siler; girişte gelen hatayı gösterir", () => {
    const storage = memoryStorage();
    storage.setItem("king.online", JSON.stringify({ code: "111111", token: TOKEN, seat: 1, name: "X", savedAt: Date.now() }));
    const { store, socket } = setup(storage);
    store.getState().resume();
    socket().accept();
    socket().receive({ type: "error", code: "badToken" });
    expect(store.getState().problem).toBe("badToken");
    expect(store.getState().saved).toBeNull();
    expect(storage.getItem("king.online")).toBeNull();

    store.getState().join("222222", "Y");
    socket().accept();
    socket().receive({ type: "error", code: "full" });
    expect(store.getState().status).toBe("idle");
    expect(store.getState().problem).toBe("full");
  });

  it("sunucu kapatınca (başka cihazdan açıldı) yeniden bağlanmaz", () => {
    const { store, socket } = setup();
    store.getState().join("123456", "Ben");
    socket().accept();
    socket().receive({ type: "welcome", code: "123456", seat: 2, token: TOKEN });
    socket().receive({ type: "closed", reason: "replaced" });
    expect(store.getState().problem).toBe("replaced");
    expect(store.getState().session).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(FakeSocket.all.length).toBe(1);
  });

  it("odadan çıkınca sunucuya haber verir ve kaydı siler", () => {
    const { store, storage, socket } = setup();
    store.getState().join("123456", "Ben");
    socket().accept();
    socket().receive({ type: "welcome", code: "123456", seat: 2, token: TOKEN });
    const ws = socket();
    store.getState().leave();
    expect(ws.sent.at(-1)).toEqual({ type: "leave" });
    expect(storage.getItem("king.online")).toBeNull();
    expect(store.getState().session).toBeNull();
  });

  it("ana menüye dönünce bağlantıyı kapatır ama odayı unutmaz", () => {
    const { store, socket } = setup();
    store.getState().join("123456", "Ben");
    socket().accept();
    socket().receive({ type: "welcome", code: "123456", seat: 2, token: TOKEN });
    store.getState().suspend();
    expect(socket().readyState).toBe(3);
    expect(store.getState().session).toBeNull();
    expect(store.getState().saved).toMatchObject({ code: "123456", token: TOKEN });
    vi.advanceTimersByTime(10_000);
    expect(FakeSocket.all.length).toBe(1);
  });
});
