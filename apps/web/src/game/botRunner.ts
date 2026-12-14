/**
 * Bot kararlarını Web Worker'da hesaplatan karar verici. Worker kurulamazsa ya da hata verirse
 * karar ana iş parçacığında (eşzamanlı) hesaplanır: oyun her durumda sürer.
 */
import { botDecision, type BotDecision, type GameSession } from "./session";
import type { BotDecider } from "./store";

export interface BotRequest {
  readonly id: number;
  readonly session: GameSession;
}

export type BotResponse =
  | { readonly id: number; readonly decision: BotDecision | null }
  | { readonly id: number; readonly error: string };

interface Waiting {
  resolve(decision: BotDecision | null): void;
  reject(error: Error): void;
}

/** Worker tabanlı karar verici; Worker desteklenmiyorsa null. */
export function createWorkerDecider(create: () => Worker = defaultWorker): BotDecider | null {
  if (typeof Worker === "undefined") return null;
  let worker: Worker;
  try {
    worker = create();
  } catch {
    return null;
  }
  const waiting = new Map<number, Waiting>();
  let nextId = 0;
  let broken = false;

  worker.onmessage = (event: MessageEvent<BotResponse>) => {
    const entry = waiting.get(event.data.id);
    if (entry === undefined) return;
    waiting.delete(event.data.id);
    if ("error" in event.data) entry.reject(new Error(event.data.error));
    else entry.resolve(event.data.decision);
  };
  worker.onerror = () => {
    broken = true;
    for (const entry of waiting.values()) entry.reject(new Error("Worker hatası"));
    waiting.clear();
  };

  return (session) => {
    if (broken) return botDecision(session);
    const id = ++nextId;
    return new Promise<BotDecision | null>((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, session } satisfies BotRequest);
    });
  };
}

function defaultWorker(): Worker {
  return new Worker(new URL("./bot.worker.ts", import.meta.url), { type: "module" });
}
