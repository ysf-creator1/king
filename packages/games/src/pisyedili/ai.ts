/**
 * Pis Yedili yapay zekâsı (yalnız görüş).
 * - Kolay: oynayabildiği kartlardan rastgele; valeyi hemen harcar, "Tek" demeyi bazen unutur.
 * - Orta: cezası yüksek kartı önce atar, valeyi sona saklar, rengi elinde en çok olana çevirir.
 * - Zor: ayrıca sıradakinin elindeki kart sayısına ve hangi renklerde çektiğine bakar: az kartı kalana 7 ve 8 basar, onun olmadığı renge çevirir;
 *   10'u sıradaki bitmeye yakınken atar, asla bir daha oynayıp diğerlerine kart çektirir.
 */
import { pickRandom, type Level } from "../core.js";
import { SUITS, rankOf, suitOf, type CardId, type Suit } from "../cards/tricks.js";
import { ACE, EIGHT, JACK, SEVEN, TEN, penalty, pisYediliNext, playable, type PisYediliMove, type PisYediliView } from "./view.js";

function bestSuit(view: PisYediliView, level: Level, without: CardId): Suit {
  const hand = view.hand.filter((c) => c !== without && rankOf(c) !== JACK);
  const nextSeat = pisYediliNext(view, view.me);
  const score = (suit: Suit) =>
    hand.filter((c) => suitOf(c) === suit).reduce((sum, c) => sum + 1 + penalty(c) / 30, 0) + (level === "hard" && view.lacking[nextSeat]!.includes(suit) ? 1.5 : 0);
  return SUITS.reduce((a, b) => (score(b) > score(a) ? b : a));
}

export function decidePisYedili(view: PisYediliView, level: Level, random: () => number): PisYediliMove {
  const options = playable(view);
  if (options.length === 0) return view.drawn !== null ? { type: "pass" } : { type: "draw" };
  const choose = (card: CardId): PisYediliMove => ({
    type: "play",
    card,
    ...(rankOf(card) === JACK ? { suit: level === "easy" ? pickRandom(SUITS, random) : bestSuit(view, level, card) } : {}),
    ...(view.hand.length === 2 ? { tek: level !== "easy" || random() < 0.7 } : {}),
  });
  if (level === "easy") return choose(pickRandom(options, random));
  const nextSeat = pisYediliNext(view, view.me);
  const nextCards = view.handCounts[nextSeat]!;
  const left = view.hand.length;
  const value = (card: CardId): number => {
    const rank = rankOf(card);
    let v = penalty(card);
    // Vale son çare: elde az kart kalınca ya da başka kart yoksa.
    if (rank === JACK) v = left <= 2 ? 40 : -20;
    if (level === "hard") {
      if ((rank === SEVEN || rank === EIGHT) && nextCards <= 2) v += 30;
      if (rank === SEVEN && view.pending > 0) v += 50;
      // İki kişide 8 sırayı bana geri getirir: bir kart daha atarım.
      if (rank === EIGHT && view.players === 2 && view.hand.length > 1) v += 12;
      if (rank === ACE) v += 8;
      // Yön dönünce sıra, bitmeye yakın olandan uzaklaşır (ya da ona gider).
      if (rank === TEN && view.players > 2) {
        const prevCards = view.handCounts[pisYediliNext(view, view.me, -1)]!;
        v += nextCards <= 2 && prevCards > nextCards ? 20 : prevCards <= 2 && nextCards > prevCards ? -15 : 0;
      }
      // Sıradakinin olmadığı renge geçmek.
      if (rank !== JACK && view.lacking[nextSeat]!.includes(suitOf(card))) v += 6;
      // Elde aynı renkten kart kalsın: sonraki tur da oynanabilsin.
      v += view.hand.filter((c) => c !== card && suitOf(c) === suitOf(card)).length * 1.5;
    }
    return v + random() * 0.01;
  };
  return choose(options.reduce((a, b) => (value(b) > value(a) ? b : a)));
}
