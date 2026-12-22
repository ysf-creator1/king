/** Kontratlar: cezalı kartlar ve puanlama (docs/KURALLAR.md §2). */
import { JACK, KING, QUEEN, rankOf, suitOf, type CardId } from "./cards.js";
import type { ContractKind, PenaltyKind, TableRules } from "./rules.js";
import type { CompletedTrick, PerSeat } from "./types.js";

/** Kartın bu kontratta cezalı kart olup olmadığı. El Almaz, Son İki ve kozda cezalı kart yoktur. */
export function isPenaltyCard(kind: ContractKind, card: CardId): boolean {
  switch (kind) {
    case "kupa":
      return suitOf(card) === "H";
    case "erkek": {
      const r = rankOf(card);
      return r === KING || r === JACK;
    }
    case "kiz":
      return rankOf(card) === QUEEN;
    case "rifki":
      return card === "H13";
    default:
      return false;
  }
}

/** Kart cezası olan kontratlar ve destedeki cezalı kart sayısı. */
export const PENALTY_CARD_COUNT: Readonly<Partial<Record<PenaltyKind, number>>> = {
  kupa: 13,
  erkek: 8,
  kiz: 4,
  rifki: 1,
};

/** Ceza kartı tutulamaz kuralının geçerli olduğu kontratlar (KURALLAR §6). */
export const DROP_WHEN_BEATEN_KINDS: readonly ContractKind[] = ["kiz", "erkek", "rifki"];

/**
 * Bir elde dağıtılan birim sayısı: alınan el (El Almaz, koz), cezalı kart (kupa 13, erkek 8,
 * kız 4, Rıfkı 1) ya da son iki el (2). Hesaplayıcı girişleri bu toplama uymalıdır.
 */
export function handUnits(kind: ContractKind): number {
  switch (kind) {
    case "elAlmaz":
    case "koz":
      return 13;
    case "sonIki":
      return 2;
    default:
      return PENALTY_CARD_COUNT[kind] ?? 0;
  }
}

/**
 * Oyuncuların bu elde aldığı birim sayısı (`handUnits` ile aynı birim): koz ve El Almaz'da
 * alınan el, Son İki'de son iki elden alınan, öbürlerinde alınan cezalı kart.
 */
export function unitsTaken(kind: ContractKind, tricks: readonly CompletedTrick[]): PerSeat<number> {
  const taken = [0, 0, 0, 0];
  tricks.forEach((trick, index) => {
    switch (kind) {
      case "elAlmaz":
      case "koz":
        taken[trick.winner]! += 1;
        break;
      case "sonIki":
        if (index >= 11) taken[trick.winner]! += 1;
        break;
      default:
        for (const play of trick.plays) if (isPenaltyCard(kind, play.card)) taken[trick.winner]! += 1;
    }
  });
  return taken as unknown as PerSeat<number>;
}

/** Bir elde dağıtılan toplam puan (bütün cezalar alındığında / bütün eller oynandığında). */
export function handTotal(kind: ContractKind, rules: TableRules): number {
  return handUnits(kind) * rules.scores[kind];
}

/**
 * Elin puanı: alınan el listesine göre (`tricks` oynanış sırasıyla).
 * Yarım kalmış bir el için o ana kadarki puanı verir.
 */
export function scoreHand(kind: ContractKind, tricks: readonly CompletedTrick[], rules: TableRules): PerSeat<number> {
  const scores = [0, 0, 0, 0];
  const unit = rules.scores[kind];
  tricks.forEach((trick, index) => {
    switch (kind) {
      case "elAlmaz":
      case "koz":
        scores[trick.winner]! += unit;
        break;
      case "sonIki":
        if (index >= 11) scores[trick.winner]! += unit;
        break;
      default:
        for (const play of trick.plays) {
          if (isPenaltyCard(kind, play.card)) scores[trick.winner]! += unit;
        }
    }
  });
  return scores as unknown as PerSeat<number>;
}
