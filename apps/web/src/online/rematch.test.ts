import type { RoomInfo, SeatStatus } from "@king/protocol";
import { describe, expect, it } from "vitest";
import { rematchInfo } from "./rematch";

const human = (patch: Partial<Extract<SeatStatus, { kind: "human" }>> = {}): SeatStatus => ({ kind: "human", name: "Ayla", connected: true, away: false, ...patch });
const room = (seats: SeatStatus[], rematchAsks: number[] = [], extra: object = {}) =>
  ({ game: "satranc", code: "1", phase: "over", host: 0, seats, rules: {}, botLevel: "easy", turnSeconds: 0, rematchAsks, ...extra }) as unknown as RoomInfo;

describe("rövanş durumu", () => {
  const two = [human(), human()];

  it("kurucu ve misafir aynı adımları görür: istek, onay bekleme, başlama", () => {
    expect([0, 1].map((me) => rematchInfo(room(two), me).step)).toEqual(["idle", "idle"]);
    expect([0, 1].map((me) => rematchInfo(room(two, [0]), me).step)).toEqual(["waiting", "asked"]);
    expect([0, 1].map((me) => rematchInfo(room(two, [1]), me).step)).toEqual(["asked", "waiting"]);
    expect([0, 1].map((me) => rematchInfo(room(two, [0, 1]), me).step)).toEqual(["starting", "starting"]);
  });

  it("karşıdaki kalktıysa ya da uzun süre bağlı değilse yalnız kalınır; kısa kopuklukta beklenir", () => {
    expect(rematchInfo(room([human(), human({ connected: false, away: true, left: true })], [0]), 0)).toMatchObject({ step: "alone", missing: [1], seats: ["ready", "gone"] });
    expect(rematchInfo(room([human(), human({ connected: false, away: true })]), 0)).toMatchObject({ step: "alone", seats: ["deciding", "away"] });
    expect(rematchInfo(room([human(), human({ connected: false })]), 0).step).toBe("idle");
    expect(rematchInfo(room([human(), { kind: "bot", level: "easy" }]), 0)).toMatchObject({ step: "alone", missing: [] });
  });

  it("dört kişide kabul edenler ve beklenenler ayrılır; maç numarası biten partilerden", () => {
    const four = [human(), human(), { kind: "bot", level: "easy" } as const, human()];
    expect(rematchInfo(room(four, [1], { matches: 2 }), 0)).toMatchObject({ step: "asked", wanting: [1], deciding: [3], next: 3 });
    expect(rematchInfo(room(four, [], { series: [1, 1, 0, 0] }), 0).next).toBe(3);
  });
});
