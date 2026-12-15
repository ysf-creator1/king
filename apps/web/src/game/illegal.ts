/**
 * Oynanamayan bir karta dokunulunca gösterilecek kısa neden (TASARIM §5: "Hataya izin verme").
 * Yalnız oyuncunun görebildiği bilgiyle çalışır.
 */
import { isPenaltyCard, rankOf, suitOf, type CardId, type PlayerView } from "@king/engine";

export type IllegalReason =
  | "notYourTurn"
  | "followSuit"
  | "mustRuff"
  | "mustOvertakeTrump"
  | "noTrumpLead"
  | "noHeartLead"
  | "mustDiscardPenalty"
  | "mustDropPenalty"
  | "mustOvertake";

/** Nedeni bulmak için gereken alanlar (oyun görüşü ya da ders sahnesi). */
export type IllegalContext = Pick<PlayerView, "phase" | "turn" | "seat" | "contract" | "trump" | "hand"> & {
  readonly currentTrick: Pick<PlayerView["currentTrick"], "plays">;
};

export function illegalReason(view: IllegalContext, card: CardId, legal: readonly CardId[]): IllegalReason {
  if (view.phase !== "play" || view.turn !== view.seat || view.contract === null) return "notYourTurn";
  const plays = view.currentTrick.plays;
  const suit = suitOf(card);
  if (plays.length === 0) return suit === view.trump ? "noTrumpLead" : "noHeartLead";

  const led = suitOf(plays[0]!.card);
  const hasLed = view.hand.some((c) => suitOf(c) === led);
  if (hasLed && suit !== led) return "followSuit";

  // Koz: renk izleniyorsa yasak kart ancak küçük kozdur; renk yoksa koz atmak gerekir.
  if (view.contract === "koz") return suit === view.trump ? "mustOvertakeTrump" : "mustRuff";
  if (!hasLed) return "mustDiscardPenalty";
  // Rengi izliyor ama bu kart yasak: ya ceza kartını bırakmalı ya da yerdekini geçmeli.
  if (legal.some((c) => isPenaltyCard(view.contract!, c)) && !isPenaltyCard(view.contract, card)) return "mustDropPenalty";
  const top = Math.max(...plays.filter((p) => suitOf(p.card) === led).map((p) => rankOf(p.card)));
  return rankOf(card) < top ? "mustOvertake" : "mustDropPenalty";
}
