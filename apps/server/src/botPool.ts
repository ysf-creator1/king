/**
 * Bot kararları iş parçacığı havuzunda: Ekstra zor bir kararda ~800 ms hesap yapar; ana iş
 * parçacığında yapılsa o sürede bütün odaların mesajları bekler.
 * İş parçacığı çökerse bekleyen işler reddedilir (oda Kolay karara düşer) ve yenisi açılır.
 */
import { Worker } from "node:worker_threads";
import type { BotAnswer, BotDecider, BotRequest } from "./bots.js";

interface Job {
  resolve(answer: BotAnswer): void;
  reject(error: Error): void;
}

interface Slot {
  worker: Worker;
  readonly jobs: Map<number, Job>;
}

export interface WorkerPool {
  readonly decide: BotDecider;
  close(): Promise<void>;
}

export type WorkerReply = { readonly id: number; readonly answer: BotAnswer } | { readonly id: number; readonly error: string };

export function createWorkerPool(file: URL, size: number): WorkerPool {
  let nextId = 0;
  let closing = false;
  const slots: Slot[] = [];

  const spawn = (slot?: Slot): Slot => {
    const worker = new Worker(file);
    const target: Slot = slot ?? { worker, jobs: new Map() };
    target.worker = worker;
    worker.on("message", (reply: WorkerReply) => {
      const job = target.jobs.get(reply.id);
      if (!job) return;
      target.jobs.delete(reply.id);
      if ("error" in reply) job.reject(new Error(reply.error));
      else job.resolve(reply.answer);
    });
    const fail = (error: Error) => {
      for (const job of target.jobs.values()) job.reject(error);
      target.jobs.clear();
    };
    worker.on("error", fail);
    worker.on("exit", (code) => {
      fail(new Error(`Bot iş parçacığı kapandı (${code})`));
      if (!closing) spawn(target);
    });
    return target;
  };

  for (let i = 0; i < Math.max(1, size); i++) slots.push(spawn());

  const decide: BotDecider = (request: BotRequest) => {
    // En az işi olan iş parçacığı.
    const slot = slots.reduce((a, b) => (b.jobs.size < a.jobs.size ? b : a));
    const id = ++nextId;
    return new Promise<BotAnswer>((resolve, reject) => {
      slot.jobs.set(id, { resolve, reject });
      slot.worker.postMessage({ id, request });
    });
  };

  return {
    decide,
    async close() {
      closing = true;
      await Promise.all(slots.map((s) => s.worker.terminate()));
    },
  };
}
