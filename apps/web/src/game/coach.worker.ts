/**
 * Koç hesabı ayrı iş parçacığında (SPEC §2: Koç hesabı arayüzü dondurmasın). Botların Worker'ından
 * ayrıdır: insan düşünürken botlar beklemez, botlar düşünürken koç beklemez.
 */
import { computeAdvice, type CoachRequest, type CoachResponse } from "./coach";

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<{ id: number; request: CoachRequest }>) => void) | null;
  postMessage(message: CoachResponse): void;
};

scope.onmessage = (event) => {
  const { id, request } = event.data;
  try {
    scope.postMessage({ id, advice: computeAdvice(request) });
  } catch (error) {
    scope.postMessage({ id, error: String(error) });
  }
};
