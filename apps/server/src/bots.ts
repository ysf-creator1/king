/**
 * Sunucudaki yapay zekâ kararları. Bot yalnız kendi `PlayerView`'unu görür (docs/AI.md §1):
 * istek düz JSON olduğu için iş parçacığına (`botWorker.ts`) olduğu gibi gönderilir.
 */
import { policyFor } from "@king/ai";
import { legalCardsFromView, legalContractsFromView, type CardId, type ContractKind, type PlayerView, type Suit } from "@king/engine/view";
import { createRandom } from "@king/engine";
import type { BotLevel } from "@king/protocol";

export interface BotRequest {
  readonly view: PlayerView;
  readonly level: BotLevel;
  readonly seed: number;
}

export type BotAnswer =
  | { readonly type: "playCard"; readonly card: CardId }
  | { readonly type: "selectContract"; readonly contract: ContractKind; readonly trump: Suit | null };

/** Kararı veren işlev: aynı iş parçacığında (test) ya da iş parçacığı havuzunda. */
export type BotDecider = (request: BotRequest) => Promise<BotAnswer>;

/** Kararı hemen hesaplar. Sıra görüşteki oyuncuda değilse hata. */
export function decideNow({ view, level, seed }: BotRequest): BotAnswer {
  const rng = createRandom(seed);
  const policy = policyFor(level);
  if (view.phase === "select") {
    const legal = legalContractsFromView(view);
    if (legal.length === 0) throw new Error("Seçim sırası bu oyuncuda değil");
    const choice = policy.chooseContract(view, legal, rng);
    return { type: "selectContract", contract: choice.contract, trump: choice.trump };
  }
  const legal = legalCardsFromView(view);
  if (legal.length === 0) throw new Error("Oynama sırası bu oyuncuda değil");
  return { type: "playCard", card: policy.chooseCard(view, legal, rng) };
}

/** Zayıf koz elinde yeniden dağıtım istesin mi (ucuz; ana iş parçacığında). */
export function wantsRedeal(view: PlayerView, level: BotLevel, seed: number): boolean {
  return policyFor(level).wantsRedeal(view, createRandom(seed));
}

export const inlineDecider: BotDecider = (request) => Promise.resolve().then(() => decideNow(request));
