/**
 * Determinizasyon: bilinmeyen kartları çıkarımlara uyan rastgele bir dağılımla rakiplere dağıtır
 * (docs/AI.md §2, Ekstra zor). Dağılım YALNIZ çıkarımlara dayanır; gerçek ellere asla bakılmaz.
 */
import { SEATS, type CardId, type PerSeat, type Seat } from "@king/engine/view";
import type { Inference } from "./inference.js";

/** Ağırlığa göre rastgele sıralama (ağırlık 0 olanlar sona). */
function weightedOrder(seats: readonly Seat[], weight: (s: Seat) => number, rng: () => number): Seat[] {
  const pool = [...seats];
  const out: Seat[] = [];
  while (pool.length > 0) {
    const total = pool.reduce<number>((sum, s) => sum + Math.max(0, weight(s)), 0);
    let at = 0;
    if (total > 0) {
      let r = rng() * total;
      while (at < pool.length - 1 && r >= Math.max(0, weight(pool[at]!))) {
        r -= Math.max(0, weight(pool[at]!));
        at++;
      }
    }
    out.push(pool.splice(at, 1)[0]!);
  }
  return out;
}

/**
 * Bilinmeyen kartları, her rakibin kart sayısına ve olası kartlarına uyacak şekilde dağıtır.
 * Kart başına adayları rastgele (kalan boş yere göre ağırlıklı) dener; yer kalmazsa artırma yolu
 * ile başka kartları kaydırır (iki parçalı eşleme). Uygun dağılım varsa her zaman bulur.
 * Çıkarımlar çelişirse (olmamalı) kısıtları bırakıp yalnız kart sayılarına uyar.
 */
export function sampleHands(inference: Inference, rng: () => number): PerSeat<readonly CardId[]> {
  const me = inference.seat;
  const others = SEATS.filter((s) => s !== me);
  const cards = [...inference.unknown];
  // Karıştır (Fisher–Yates), sonra en kısıtlı kartlar önce.
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j]!, cards[i]!];
  }
  const possible = new Map<Seat, Set<CardId>>(others.map((s) => [s, new Set(inference.possible[s])]));
  const candidates = (card: CardId) => others.filter((s) => possible.get(s)!.has(card));
  cards.sort((a, b) => candidates(a).length - candidates(b).length);

  const result = tryAssign(cards, others, inference.counts, candidates, rng);
  const hands = result ?? tryAssign(cards, others, inference.counts, () => others, rng)!;
  const out: CardId[][] = [[], [], [], []];
  out[me] = [...inference.possible[me]];
  for (const s of others) out[s] = hands.get(s)!;
  return out as unknown as PerSeat<readonly CardId[]>;
}

function tryAssign(
  cards: readonly CardId[],
  seats: readonly Seat[],
  counts: PerSeat<number>,
  candidates: (card: CardId) => readonly Seat[],
  rng: () => number,
): Map<Seat, CardId[]> | null {
  const owner = new Map<CardId, Seat>();
  const held = new Map<Seat, CardId[]>(seats.map((s) => [s, []]));
  const free = (s: Seat) => counts[s] - held.get(s)!.length;

  const place = (card: CardId, seat: Seat) => {
    owner.set(card, seat);
    held.get(seat)!.push(card);
  };
  const unplace = (card: CardId) => {
    const seat = owner.get(card)!;
    const list = held.get(seat)!;
    list.splice(list.indexOf(card), 1);
    owner.delete(card);
  };

  /** Kartı bir yere koyar; gerekirse yerleşmiş bir kartı başka yere kaydırır. */
  const augment = (card: CardId, visited: Set<Seat>): boolean => {
    const options = weightedOrder(candidates(card), (s) => free(s) + 0.5, rng);
    for (const s of options) {
      if (free(s) > 0) {
        place(card, s);
        return true;
      }
    }
    for (const s of options) {
      if (visited.has(s)) continue;
      visited.add(s);
      for (const other of [...held.get(s)!]) {
        unplace(other);
        place(card, s);
        if (augment(other, visited)) return true;
        unplace(card);
        place(other, s);
      }
    }
    return false;
  };

  for (const card of cards) {
    if (!augment(card, new Set())) return null;
  }
  if (seats.some((s) => free(s) !== 0)) return null;
  return held;
}
