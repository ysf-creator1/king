/** Bot iş parçacığı: istek (PlayerView + seviye + tohum) gelir, karar döner. */
import { parentPort } from "node:worker_threads";
import { decideNow, type BotRequest } from "./bots.js";
import type { WorkerReply } from "./botPool.js";

parentPort?.on("message", ({ id, request }: { id: number; request: BotRequest }) => {
  let reply: WorkerReply;
  try {
    reply = { id, answer: decideNow(request) };
  } catch (error) {
    reply = { id, error: String(error) };
  }
  parentPort?.postMessage(reply);
});
