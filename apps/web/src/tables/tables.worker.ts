/** Yeni oyunların bot kararları ayrı iş parçacığında: hesap arayüzü dondurmasın. */
import { decideJob, type BotJob } from "./store";

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<{ id: number; job: BotJob }>) => void) | null;
  postMessage(message: { id: number; move?: unknown; error?: string }): void;
};

scope.onmessage = ({ data: { id, job } }) => {
  try {
    scope.postMessage({ id, move: decideJob(job) });
  } catch (error) {
    scope.postMessage({ id, error: String(error) });
  }
};
