/**
 * Koltuk döndürme: istemci masayı hep "ben 0. koltuktayım (ekranın altı)" diye çizer.
 * Çevrimiçinde oyuncu herhangi bir koltukta olabilir; görüş ve olaylardaki her koltuk numarası
 * `s → (s − offset) mod 4` ile kaydırılır. Kaydırma oyun yönünü, seçim haklarını ve yasal hamleleri
 * korur (bütün koltuklar aynı miktarda kayar; test: rotate.test.ts).
 */
import type { GameEvent, PerSeat, PlayerView, Seat, TrickPlay } from "@king/engine/view";

/** Mutlak koltuğu, `offset` koltuğu 0 olacak şekilde göreli koltuğa çevirir. */
export function rotateSeat(seat: Seat, offset: number): Seat {
  return ((((seat - offset) % 4) + 4) % 4) as Seat;
}

/** Göreli koltuktan mutlak koltuğa (rotateSeat'in tersi). */
export function unrotateSeat(seat: Seat, offset: number): Seat {
  return rotateSeat(seat, -offset);
}

/** Koltuk başına dizi: göreli i. öğe mutlak (i + offset). koltuğunki. */
export function rotatePerSeat<T>(values: PerSeat<T>, offset: number): PerSeat<T> {
  return [0, 1, 2, 3].map((i) => values[unrotateSeat(i as Seat, offset)]) as unknown as PerSeat<T>;
}

const rotatePlays = (plays: readonly TrickPlay[], offset: number): TrickPlay[] =>
  plays.map((p) => ({ seat: rotateSeat(p.seat, offset), card: p.card }));

/** Görüşteki bütün koltuk numaralarını kaydırır. */
export function rotateView(view: PlayerView, offset: number): PlayerView {
  const r = (s: Seat) => rotateSeat(s, offset);
  return {
    ...view,
    seat: r(view.seat),
    selector: r(view.selector),
    turn: view.turn === null ? null : r(view.turn),
    handCounts: rotatePerSeat(view.handCounts, offset),
    currentTrick: { leader: r(view.currentTrick.leader), plays: rotatePlays(view.currentTrick.plays, offset) },
    trickHistory: view.trickHistory.map((t) => ({
      leader: r(t.leader),
      plays: rotatePlays(t.plays, offset),
      winner: r(t.winner),
    })),
    tricksTaken: rotatePerSeat(view.tricksTaken, offset),
    penaltyCardsTaken: rotatePerSeat(view.penaltyCardsTaken, offset),
    handScores: rotatePerSeat(view.handScores, offset),
    totals: rotatePerSeat(view.totals, offset),
    history: view.history.map((h) => ({ ...h, selector: r(h.selector), scores: rotatePerSeat(h.scores, offset) })),
    kingBy: view.kingBy === null ? null : r(view.kingBy),
  };
}

/** Olaydaki koltuk numaralarını kaydırır. */
export function rotateEvent(event: GameEvent, offset: number): GameEvent {
  const r = (s: Seat) => rotateSeat(s, offset);
  switch (event.type) {
    case "handDealt":
      return { ...event, selector: r(event.selector) };
    case "contractSelected":
    case "redealRequested":
    case "cardPlayed":
      return { ...event, seat: r(event.seat) };
    case "trickWon":
      return { ...event, seat: r(event.seat), plays: rotatePlays(event.plays, offset) };
    case "handScored":
      return { ...event, scores: rotatePerSeat(event.scores, offset), totals: rotatePerSeat(event.totals, offset) };
    case "gameOver":
      return {
        ...event,
        totals: rotatePerSeat(event.totals, offset),
        winners: event.winners.map(r),
        kingBy: event.kingBy === null ? null : r(event.kingBy),
      };
  }
}
