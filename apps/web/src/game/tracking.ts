/**
 * Kart takibi ve kalan ceza sayacı için görüşten hesaplar (yalnız açık bilgi: oynanan kartlar ve
 * kendi elin). Renk yoklukları `infer()` çıkarımlarından gelir.
 */
import { PENALTY_CARD_COUNT, SEATS, suitOf, type CardId, type PlayerView, type Seat, type Suit } from "@king/engine";
import { format, strings } from "../i18n";

/** Bu elde çıkmış (oynanmış ya da yerde) kartlar. */
export function playedCards(view: PlayerView): Set<CardId> {
  const out = new Set<CardId>();
  for (const t of view.trickHistory) for (const p of t.plays) out.add(p.card);
  for (const p of view.currentTrick.plays) out.add(p.card);
  return out;
}

/** Kalan ceza / el / koz bilgisi ("9 kupa (ceza) duruyor"); kontrat yoksa null. */
export function remainingText(view: PlayerView): string | null {
  const contract = view.contract;
  if (contract === null) return null;
  const t = strings.tracker.remaining;
  const tricksLeft = 13 - view.trickHistory.length;
  switch (contract) {
    case "kupa":
    case "kiz":
    case "erkek": {
      const taken = SEATS.reduce<number>((n, s) => n + view.penaltyCardsTaken[s].length, 0);
      return format(t[contract], { n: (PENALTY_CARD_COUNT[contract] ?? 0) - taken });
    }
    case "rifki":
      return SEATS.some((s) => view.penaltyCardsTaken[s].length > 0) ? t.rifkiGone : t.rifki;
    case "elAlmaz":
      return format(t.elAlmaz, { n: tricksLeft });
    case "sonIki":
      return tricksLeft > 2 ? format(t.sonIki, { n: tricksLeft - 2 }) : format(t.elAlmaz, { n: tricksLeft });
    case "koz": {
      if (view.trump === null) return null;
      const played = playedCards(view);
      const mine = new Set(view.hand);
      let out = 13;
      for (const c of played) if (suitOf(c) === view.trump) out--;
      for (const c of mine) if (suitOf(c) === view.trump) out--;
      return format(t.koz, { n: out });
    }
  }
}

/** Plakadaki "renk bitti" göstergesi için koltuk başına bilinen yoklukların listesi. */
export type VoidMap = Readonly<Record<Exclude<Seat, 0>, readonly Suit[]>>;
