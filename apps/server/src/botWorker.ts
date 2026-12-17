/** Bot iş parçacığı: istek (oyun, görüş, seviye, tohum) gelir, karar döner. */
import { parentPort } from "node:worker_threads";
import { decideAny, type BotRequest } from "./bots.js";
import type { WorkerReply } from "./botPool.js";

parentPort?.on("message", ({ id, request }: { id: number; request: BotRequest }) => {
  let reply: WorkerReply;
  try {
    reply = { id, answer: decideAny(request) };
  } catch (error) {
    reply = { id, error: String(error) };
  }
  parentPort?.postMessage(reply);
});
