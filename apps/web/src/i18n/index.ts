import { rankOf, suitOf, type CardId, type ContractKind, type Suit } from "@king/engine";
import { tr } from "./tr";

export type { Strings } from "./tr";

/** Etkin dil. Şimdilik yalnız Türkçe. */
export const strings = tr;

/** `{ad}` yer tutucularını doldurur. */
export function format(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in params ? String(params[key]) : match));
}

/** Puan gösterimi: artı işaretli, eksi için gerçek eksi işareti (−). */
/** Toplam puan: eksi işareti tipografik (−6), artıda işaret yok. */
/** Türkçe ondalık: 0.5 → "0,5" (beraberlikte yarım puan). */
const decimal = (n: number) => String(n).replace(".", ",");

export function formatTotal(n: number): string {
  return n < 0 ? `−${decimal(-n)}` : decimal(n);
}

export function formatScore(n: number): string {
  if (n > 0) return `+${decimal(n)}`;
  if (n < 0) return `−${decimal(-n)}`;
  return "0";
}

/** Kart köşesindeki kısa değer: A K Q J 10 … 2. */
export function rankLabel(card: CardId): string {
  const r = rankOf(card);
  return r === 14 ? "A" : r === 13 ? "K" : r === 12 ? "Q" : r === 11 ? "J" : String(r);
}

/** Ekran okuyucu adı: "Maça 10", "Kupa Papaz". */
export function cardName(card: CardId): string {
  const r = rankOf(card);
  const rank = r >= 11 ? strings.ranks[String(r) as keyof typeof strings.ranks] : String(r);
  return `${strings.suits[suitOf(card)]} ${rank}`;
}

export function contractName(contract: ContractKind, trump: Suit | null = null): string {
  if (contract === "koz" && trump !== null) return format(strings.contracts.kozWithSuit, { suit: strings.suits[trump] });
  return strings.contracts[contract];
}
