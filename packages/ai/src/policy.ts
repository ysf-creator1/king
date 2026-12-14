import type { CardId, ContractKind, PlayerView, Suit } from "@king/engine/view";

export type Difficulty = "easy" | "medium" | "hard" | "expert";

export const DIFFICULTIES: readonly Difficulty[] = ["easy", "medium", "hard", "expert"];

export interface ContractChoice {
  readonly contract: ContractKind;
  readonly trump: Suit | null;
}

/**
 * Bir yapay zekâ politikası yalnız oyuncunun kendi görüşünü (`PlayerView`) alır.
 * `legal` motorun o an için hesapladığı yasal kartlar ya da kontratlardır.
 * `rng` [0, 1) üretir; aynı görüş ve aynı rng aynı kararı verir.
 */
export interface CardPolicy {
  readonly difficulty: Difficulty;
  chooseCard(view: PlayerView, legal: readonly CardId[], rng: () => number): CardId;
  chooseContract(view: PlayerView, legal: readonly ContractKind[], rng: () => number): ContractChoice;
  /** Koz elinde zayıf el varken yeniden dağıtım istesin mi (`view.canRequestRedeal` doğruysa sorulur). */
  wantsRedeal(view: PlayerView, rng: () => number): boolean;
}

/** Diziden rastgele bir öğe. Dizi boşsa hata: çağıran yasal seçenek olduğunu garanti eder. */
export function pick<T>(items: readonly T[], rng: () => number): T {
  if (items.length === 0) throw new Error("Seçilecek öğe yok");
  return items[Math.min(items.length - 1, Math.floor(rng() * items.length))]!;
}
