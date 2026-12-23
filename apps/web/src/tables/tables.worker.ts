/** Yeni oyunların bot kararları ayrı iş parçacığında: hesap arayüzü dondurmasın. */
import { decideJob, wordsFor, type BotJob } from "./store";

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<{ id: number; job: BotJob }>) => void) | null;
  postMessage(message: { id: number; move?: unknown; error?: string }): void;
};

scope.onmessage = async ({ data: { id, job } }) => {
  try {
    await wordsFor(job.game);
    scope.postMessage({ id, move: decideJob(job) });
  } catch (error) {
    scope.postMessage({ id, error: String(error) });
  }
};
