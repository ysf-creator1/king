/**
 * Temel hata süzgeci: hiçbir seviyenin, Kolay'ın bile, yapmaması gereken hamleler. Kolay ve Orta bununla
 * süzülür; Zor ve üstü aynı sonuca hesapla varır (docs/AI.md §2).
 * Masaya bakan herkesin göreceği hatalardır; kart sayma ya da olasılık hesabı gerekmez.
 * Bilgi yalnız `PlayerView`'dan gelir.
 */
import { isPenaltyCard, rankOf, suitOf, trickWinner, type CardId, type PlayerView } from "@king/engine/view";

/** Rengin Ası benim gözümden daha çıkmadı mı (elimde değil, oynanmadı). */
function aceMissing(view: PlayerView, card: CardId): boolean {
  const ace = (c: CardId) => suitOf(c) === suitOf(card) && rankOf(c) === 14;
  return !view.hand.some(ace) && !view.trickHistory.some((t) => t.plays.some((p) => ace(p.card)));
}

/** Kart şu an oynanırsa temel bir hata mı. */
export function isBlunder(view: PlayerView, card: CardId, legal: readonly CardId[]): boolean {
  const contract = view.contract;
  if (contract === null) return false;
  const plays = view.currentTrick.plays;
  const high = rankOf(card) >= 13;

  if (plays.length === 0) {
    // As çıkmadan papazla açmak eli verir.
    if (contract === "koz") return rankOf(card) === 13 && suitOf(card) !== view.trump && aceMissing(view, card);
    // Küçük kart varken As ya da papazla açmak eli kendine yazar.
    if (contract === "elAlmaz") return high && legal.some((c) => rankOf(c) <= 10);
    // Kendi ceza kartıyla açmak cezayı kendine çeker. Erkek'te yalnız papaz: valeyi çoğu zaman biri geçer.
    if (contract === "erkek") return rankOf(card) === 13;
    return (contract === "rifki" || contract === "kiz") && isPenaltyCard(contract, card);
  }

  const wins = trickWinner([...plays, { seat: view.seat, card }], view.trump) === view.seat;
  const last = plays.length === 3;
  if (contract === "koz") {
    // Son sırada alınabilen el bırakılmaz; alınamayan ele As ya da papaz harcanmaz.
    if (last && !wins) return true;
    return !wins && high && legal.some((c) => rankOf(c) < 13);
  }
  if (!wins) return false;
  // Cezası belli olan eli almak: son sırada her zaman, Rıfkı ve Kız'da ceza yere düşmüşse sıra beklemeden.
  const penaltyDown = plays.some((p) => isPenaltyCard(contract, p.card));
  if (contract === "rifki" || contract === "kiz") return penaltyDown;
  if (contract === "elAlmaz") return last;
  if (contract === "sonIki") return last && view.trickHistory.length >= 11;
  return last && penaltyDown;
}

/** Yasal kartlardan temel hata olmayanlar; hepsi hataysa hepsi. */
export function withoutBlunders(view: PlayerView, legal: readonly CardId[]): readonly CardId[] {
  const fine = legal.filter((c) => !isBlunder(view, c, legal));
  return fine.length > 0 ? fine : legal;
}
