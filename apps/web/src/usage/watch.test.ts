import { describe, expect, it } from "vitest";
import { createStore } from "zustand/vanilla";
import type { GameStore } from "../game/store";
import type { OnlineStore } from "../online/store";
import type { TablesStore } from "../tables/store";
import type { UsageData } from "./track";
import { watchUsage } from "./watch";

type Loose = Record<string, unknown>;

function setup() {
  const settings = { sound: true, animSpeed: 4 };
  const game = createStore<Loose>(() => ({ screen: "menu", gameId: "king", session: null, saved: null, stats: { games: [] }, settings }));
  const tables = createStore<Loose>(() => ({ table: null, saved: {}, results: [], options: { okey: { rules: { mode: "solo", rounds: 11, deep: { x: 1 } } } } }));
  const online = createStore<Loose>(() => ({ room: null, session: null }));
  const events: [string, UsageData | undefined][] = [];
  let t = 0;
  const stop = watchUsage({
    game: game as unknown as GameStore,
    tables: tables as unknown as TablesStore,
    online: online as unknown as OnlineStore,
    track: (tur, data) => events.push([tur, data]),
    now: () => t,
  });
  return { game, tables, online, events, tick: (ms: number) => (t += ms), stop };
}

const kingSession = (id: string, phase = "play", handIndex = 0) => ({
  id,
  state: { phase, handIndex },
  seats: [{ kind: "human", difficulty: null }, { kind: "bot", difficulty: "hard" }, { kind: "bot", difficulty: "hard" }, { kind: "bot", difficulty: "hard" }],
});

describe("kullanım kayıtları: depo izleyicisi", () => {
  it("çevrimdışı oyun: başlama (masa ayarlarıyla), masada geçen süre, bitiş", () => {
    const { game, tables, events, tick } = setup();
    game.setState({ screen: "game", gameId: "okey" });
    const table = { game: "okey", level: "hard", players: 4 };
    tables.setState({ table });
    game.setState({ screen: "play" });
    tick(60_000);
    const result = { game: "okey", endedAt: 5, level: "hard", players: 4, won: true };
    tables.setState({ results: [result] });
    game.setState({ screen: "game" });
    expect(events).toEqual([
      ["ekran", { s: "game", g: "okey" }],
      ["basla", { g: "okey", cevrimici: false, devam: false, seviye: "hard", kisi: 4, bot: 3, r_mode: "solo", r_rounds: 11 }],
      ["bitti", { g: "okey", cevrimici: false, kazandi: true, seviye: "hard", kisi: 4 }],
      ["ekran", { s: "game", g: "okey" }],
      ["sure", { g: "okey", cevrimici: false, sn: 60 }],
    ]);
  });

  it("yarım oyuna dönmek devam sayılır; bırakılan oyun ayrı yazılır", () => {
    const { tables, events } = setup();
    const table = { game: "okey", level: "easy", players: 4 };
    tables.setState({ saved: { okey: table } });
    tables.setState({ table });
    tables.setState({ results: [{ game: "okey", endedAt: 9, level: "easy", players: 4, won: false, abandoned: true }] });
    expect(events.map(([tur, d]) => [tur, d?.devam ?? d?.kazandi])).toEqual([
      ["basla", true],
      ["birakti", false],
    ]);
  });

  it("süresi dolup menüde silinen King oyunu bırakma sayılmaz", () => {
    const { game, events } = setup();
    game.setState({ saved: kingSession("a") });
    game.setState({ saved: null });
    expect(events).toEqual([]);
  });

  it("King: yeni oyun, bitiş; bitmiş oyundan kalkmak bırakma sayılmaz, bitmeyen silinince sayılır", () => {
    const { game, events } = setup();
    game.setState({ screen: "table", session: kingSession("a") });
    game.setState({ session: kingSession("a", "gameOver"), stats: { games: [{ endedAt: 3, won: false, place: 2, score: -40, hands: [1, 2] }] } });
    game.setState({ screen: "menu", session: null, saved: null });
    game.setState({ screen: "table", session: kingSession("b") });
    game.setState({ screen: "menu", session: null, saved: null });
    expect(events.filter(([tur]) => tur !== "sure")).toEqual([
      ["basla", { g: "king", cevrimici: false, devam: false, seviye: "hard", kisi: 4, bot: 3 }],
      ["bitti", { g: "king", cevrimici: false, kazandi: false, sira: 2, puan: -40, el: 2 }],
      ["basla", { g: "king", cevrimici: false, devam: false, seviye: "hard", kisi: 4, bot: 3 }],
      ["birakti", { g: "king", cevrimici: false }],
    ]);
  });

  it("ayar değişikliği yalnız değişen düz değerler", () => {
    const { game, events } = setup();
    game.setState({ settings: { sound: false, animSpeed: 4 } });
    expect(events).toEqual([["ayar", { ayar: "sound", deger: "false" }]]);
  });

  it("çevrimiçi: oda, başlama (insan/bot sayısı), kazanma rövanş skorundan, süre", () => {
    const { game, online, events, tick } = setup();
    game.setState({ screen: "online" });
    const seats = [{ kind: "human" }, { kind: "human" }, { kind: "bot", level: "hard" }, { kind: "empty" }];
    const room = { code: "123456", game: "okey", phase: "lobby", host: 0, botLevel: "hard", seats, rules: { mode: "solo" }, series: [0, 0, 0, 0] };
    online.setState({ room, session: { seat: 1 } });
    online.setState({ room: { ...room, phase: "playing" } });
    tick(30_000);
    online.setState({ room: { ...room, phase: "over", series: [0, 1, 0, 0] } });
    expect(events).toEqual([
      ["ekran", { s: "online", g: "king" }],
      ["oda", { g: "okey", kurucu: false }],
      ["basla", { g: "okey", cevrimici: true, devam: false, seviye: "hard", kisi: 2, bot: 1, r_mode: "solo" }],
      ["bitti", { g: "okey", cevrimici: true, kazandi: true }],
      ["sure", { g: "okey", cevrimici: true, sn: 30 }],
    ]);
  });
});
