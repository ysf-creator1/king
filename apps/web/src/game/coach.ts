/**
 * Koç hesabı (docs/AI.md §3): insanın görüşünden kart ya da kontrat önerisi. Tarayıcıda ayrı bir
 * Web Worker'da çalışır (`coach.worker.ts`, botlardan bağımsız); Worker yoksa ana iş parçacığında.
 * Öneri tohumludur: aynı oyun ve aynı an her zaman aynı öneriyi verir.
 */
import { DEFAULT_COACH_OPTIONS, adviseCard, adviseContract, type Advice, type CoachOptions, type Rating, type Reason } from "@king/ai";
import { createRandom, legalCardsFromView, legalContractsFromView, type CardId, type PlayerView } from "@king/engine";
import { HUMAN_SEAT } from "./session";

export interface CoachRequest {
  readonly view: PlayerView;
  readonly seed: number;
}

export type CoachResponse = { readonly id: number; readonly advice: Advice | null } | { readonly id: number; readonly error: string };

/** Öneri hesaplayan işlev: eşzamanlı (testler, Worker yok) ya da Promise (Worker). */
export type CoachFn = (request: CoachRequest) => Advice | null | Promise<Advice | null>;

/**
 * İnsanın karar anının anahtarı (öneri bu ana aittir); karar sırası onda değilse null. Eldeki kartlar
 * da anahtara girer: yeniden dağıtımda el numarası aynı kalır ama kartlar değişir.
 */
export function adviceKey(view: PlayerView): string | null {
  if (view.seat !== HUMAN_SEAT) return null;
  const hand = view.hand.join(".");
  if (view.phase === "select" && view.selector === HUMAN_SEAT) return `${view.handIndex}:select:${hand}`;
  if (view.phase === "play" && view.turn === HUMAN_SEAT) {
    return `${view.handIndex}:${view.trickHistory.length}:${view.currentTrick.plays.length}:${hand}`;
  }
  return null;
}

/** Oyuna ve ana bağlı tohum (FNV-1a). */
export function adviceSeed(sessionId: string, key: string): number {
  let h = 0x811c9dc5;
  for (const ch of `${sessionId}|${key}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Öneriyi hesaplar. Karar insanda değilse null. */
export function computeAdvice({ view, seed }: CoachRequest, options: CoachOptions = DEFAULT_COACH_OPTIONS): Advice | null {
  const rng = createRandom(seed);
  if (view.phase === "select") {
    const legal = legalContractsFromView(view);
    return legal.length === 0 ? null : adviseContract(view, legal, rng, options);
  }
  if (view.phase !== "play" || view.turn !== view.seat) return null;
  const legal = legalCardsFromView(view);
  return legal.length === 0 ? null : adviseCard(view, legal, rng, options);
}

/** Worker tabanlı koç; Worker desteklenmiyorsa null. Hata olursa eşzamanlı hesaplanır. */
export function createWorkerCoach(create: () => Worker = defaultWorker): CoachFn | null {
  if (typeof Worker === "undefined") return null;
  let worker: Worker;
  try {
    worker = create();
  } catch {
    return null;
  }
  const waiting = new Map<number, { resolve(a: Advice | null): void; reject(e: Error): void }>();
  let nextId = 0;
  let broken = false;
  worker.onmessage = (event: MessageEvent<CoachResponse>) => {
    const entry = waiting.get(event.data.id);
    if (entry === undefined) return;
    waiting.delete(event.data.id);
    if ("error" in event.data) entry.reject(new Error(event.data.error));
    else entry.resolve(event.data.advice);
  };
  worker.onerror = () => {
    broken = true;
    for (const entry of waiting.values()) entry.reject(new Error("Worker hatası"));
    waiting.clear();
  };
  return (request) => {
    if (broken) return computeAdvice(request);
    const id = ++nextId;
    return new Promise<Advice | null>((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, request });
    });
  };
}

function defaultWorker(): Worker {
  return new Worker(new URL("./coach.worker.ts", import.meta.url), { type: "module" });
}

/** El analizi için insanın bir hamlesi ve koçun değerlendirmesi. */
export interface CoachMove {
  readonly key: string;
  readonly handIndex: number;
  /** Elin kaçıncı turu (0'dan). */
  readonly trickIndex: number;
  readonly card: CardId;
  /** Değerlendirme henüz gelmediyse null. */
  readonly best: CardId | null;
  readonly rating: Rating | null;
  readonly loss: number;
  readonly cardReasons: readonly Reason[];
  readonly bestReasons: readonly Reason[];
}

/** Hamleyi öneriyle değerlendirir. */
export function rateMove(move: CoachMove, advice: Advice | undefined): CoachMove {
  if (advice === undefined || advice.kind !== "card") return move;
  // Eş kartlar tek seçenektir: oynanan kart seçeneğin gösterilen kartı ya da eşi olabilir.
  const played = advice.options.find((o) => o.card === move.card || o.equivalents.includes(move.card));
  const best = advice.options[0];
  if (played === undefined || best === undefined) return move;
  return { ...move, best: advice.best, rating: played.rating, loss: played.loss, cardReasons: played.reasons, bestReasons: best.reasons };
}

/** Süren oyunun hamle kaydı (el analizi için). Oyun kaydından ayrı tutulur. */
export interface CoachLog {
  readonly sessionId: string;
  readonly moves: readonly CoachMove[];
}

/** v2: gerekçe kodları değişti (eski kayıtlar okunmaz). */
const LOG_KEY = "king.coachLog.v2";
const OLD_LOG_KEY = "king.coachLog";

export function loadCoachLog(sessionId: string, storage: Storage | undefined = globalThis.localStorage): CoachMove[] {
  try {
    storage?.removeItem(OLD_LOG_KEY);
    const raw = storage?.getItem(LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<CoachLog>;
    return parsed.sessionId === sessionId && Array.isArray(parsed.moves) ? [...parsed.moves] : [];
  } catch {
    return [];
  }
}

export function saveCoachLog(log: CoachLog | null, storage: Storage | undefined = globalThis.localStorage): void {
  try {
    if (log === null) storage?.removeItem(LOG_KEY);
    else storage?.setItem(LOG_KEY, JSON.stringify(log));
  } catch {
    // Kaydedilemezse analiz yalnız bu açılışta kalır.
  }
}
