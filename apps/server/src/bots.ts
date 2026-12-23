/**
 * Sunucudaki yapay zekâ kararları. Bot yalnız kendi görüşünü görür (docs/AI.md §1): istek düz JSON
 * olduğu için iş parçacığına (`botWorker.ts`) olduğu gibi gönderilir.
 */
import { policyFor } from "@king/ai";
import { legalCardsFromView, legalContractsFromView, type CardId, type ContractKind, type PlayerView, type Suit } from "@king/engine/view";
import { createRandom } from "@king/engine";
import "@king/games/words";
import { GAME_MODULES, type GameModule, type Level } from "@king/games";
import type { BotLevel, ModuleGameKind } from "@king/protocol";

export interface KingBotRequest {
  readonly game: "king";
  readonly view: PlayerView;
  readonly level: BotLevel;
  readonly seed: number;
}

export interface ModuleBotRequest {
  readonly game: ModuleGameKind;
  readonly view: unknown;
  readonly level: BotLevel;
  readonly seed: number;
}

export type BotRequest = KingBotRequest | ModuleBotRequest;

export type BotAnswer =
  | { readonly type: "playCard"; readonly card: CardId }
  | { readonly type: "selectContract"; readonly contract: ContractKind; readonly trump: Suit | null };

/** Kararı veren işlev: aynı iş parçacığında (test) ya da iş parçacığı havuzunda. Modül oyunlarında hamle döner. */
export interface BotDecider {
  (request: KingBotRequest): Promise<BotAnswer>;
  (request: ModuleBotRequest): Promise<unknown>;
}

/** Oyun modülleri durum türü bilinmeden kullanılır. */
export const moduleOf = (game: ModuleGameKind) => GAME_MODULES[game] as unknown as GameModule<unknown, never, unknown, Readonly<Record<string, string | number | boolean>>>;

/** Yeni oyunlarda üç seviye var. */
const levelOf = (level: BotLevel): Level => (level === "expert" ? "hard" : level);

export function decideModule({ game, view, level, seed }: ModuleBotRequest): unknown {
  return moduleOf(game).decide(view as never, levelOf(level), createRandom(seed));
}

/** Kararı hemen hesaplar. Sıra görüşteki oyuncuda değilse hata. */
export function decideNow({ view, level, seed }: Omit<KingBotRequest, "game">): BotAnswer {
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

export function decideAny(request: BotRequest): unknown {
  return request.game === "king" ? decideNow(request) : decideModule(request);
}

/** Zayıf koz elinde yeniden dağıtım istesin mi (ucuz; ana iş parçacığında). */
export function wantsRedeal(view: PlayerView, level: BotLevel, seed: number): boolean {
  return policyFor(level).wantsRedeal(view, createRandom(seed));
}

export const inlineDecider = ((request: BotRequest) => Promise.resolve().then(() => decideAny(request))) as BotDecider;
