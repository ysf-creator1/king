/**
 * Bot kararları ayrı iş parçacığında (docs/AI.md §2: Ekstra zor hesabı arayüzü dondurmasın).
 * Oturum düz JSON olarak gelir; karar `botDecision` ile, ana iş parçacığındakiyle aynı hesaplanır.
 */
import { botDecision, type GameSession } from "./session";
import type { BotRequest, BotResponse } from "./botRunner";

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<BotRequest>) => void) | null;
  postMessage(message: BotResponse): void;
};

scope.onmessage = (event) => {
  const { id, session } = event.data;
  try {
    scope.postMessage({ id, decision: botDecision(session as GameSession) });
  } catch (error) {
    scope.postMessage({ id, error: String(error) });
  }
};
