import type { CardId, ContractKind, PlayerView, Suit } from "@king/engine/view";

export type Difficulty = "easy" | "medium" | "hard" | "expert";

/**
 * Bir yapay zekâ politikası yalnız oyuncunun kendi görüşünü (`PlayerView`) alır.
 * `legal` motorun o an için hesapladığı yasal kartlardır.
 * M2'de Kolay, M3'te Orta / Zor / Ekstra zor eklenecek.
 */
export interface CardPolicy {
  readonly difficulty: Difficulty;
  chooseCard(view: PlayerView, legal: readonly CardId[], rng: () => number): CardId;
  chooseContract(view: PlayerView, legal: readonly ContractKind[], rng: () => number): { contract: ContractKind; trump: Suit | null };
}
