/** Oyun sonunda "bir maç daha": oda bilgisinden kimin ne dediği ve ekranın hangi aşamada olduğu. */
import type { RoomInfo } from "@king/protocol";

/** `gone`: masadan kalktı · `away`: uzun süredir bağlı değil · `ready`: kabul etti · `deciding`: cevap vermedi. */
export type RematchSeat = "bot" | "gone" | "away" | "ready" | "deciding";

export type RematchStep =
  /** Kimse bir şey demedi. */
  | "idle"
  /** Başkası istedi, ben cevap vermedim. */
  | "asked"
  /** Ben istedim, cevap bekliyorum. */
  | "waiting"
  /** Herkes kabul etti, maç başlıyor. */
  | "starting"
  /** Masada başka insan kalmadı. */
  | "alone";

export interface RematchInfo {
  readonly step: RematchStep;
  readonly seats: readonly RematchSeat[];
  /** Benden başka kabul edenler / cevabı beklenenler / masada olmayan insanlar (mutlak koltuklar). */
  readonly wanting: readonly number[];
  readonly deciding: readonly number[];
  readonly missing: readonly number[];
  /** Sıradaki maçın numarası. */
  readonly next: number;
}

export function rematchInfo(room: RoomInfo, me: number): RematchInfo {
  const asks = new Set(room.rematchAsks ?? []);
  const seats = room.seats.map((slot, seat): RematchSeat => {
    if (slot.kind !== "human") return "bot";
    if (slot.left) return "gone";
    if (slot.away && !slot.connected) return "away";
    return asks.has(seat) ? "ready" : "deciding";
  });
  const others = (kind: RematchSeat) => seats.flatMap((x, seat) => (x === kind && seat !== me ? [seat] : []));
  const [wanting, deciding] = [others("ready"), others("deciding")];
  const mine = asks.has(me);
  let step: RematchStep = "idle";
  if (wanting.length + deciding.length === 0) step = "alone";
  else if (mine) step = deciding.length === 0 ? "starting" : "waiting";
  else if (wanting.length > 0) step = "asked";
  const played = room.matches ?? (room.series ?? []).reduce((a, b) => a + b, 0);
  return { step, seats, wanting, deciding, missing: [...others("gone"), ...others("away")], next: played + 1 };
}
