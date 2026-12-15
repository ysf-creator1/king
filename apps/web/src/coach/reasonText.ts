/**
 * Koç gerekçe kodlarından (docs/AI.md §3, `Reason`) Türkçe metin. Metinler sözlükte (`tr.ts` → `coach`);
 * burada yalnız parametreler doldurulur. Kartlar ve renkler metin içinde simge olarak gösterildiği
 * için sonuç parça listesidir (`Segment[]`); ekran okuyucu ve testler için `toPlain()`.
 */
import type { Reason } from "@king/ai";
import { rankOf, suitOf, type CardId, type ContractKind, type Suit } from "@king/engine";
import { cardName, contractName, format, formatScore, rankLabel, strings } from "../i18n";

export type Segment = string | { readonly card: CardId } | { readonly suit: Suit };
type Param = string | number | Segment;

const c = strings.coach;

/** Şablonu doldurur; kart ve renk parametreleri ayrı parça olur. */
export function fill(template: string, params: Record<string, Param>): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const match of template.matchAll(/\{(\w+)\}/g)) {
    const key = match[1]!;
    if (!(key in params)) continue;
    out.push(template.slice(last, match.index));
    const value = params[key]!;
    out.push(typeof value === "number" ? String(value) : value);
    last = match.index! + match[0].length;
  }
  out.push(template.slice(last));
  return merge(out);
}

function merge(parts: readonly Segment[]): Segment[] {
  const out: Segment[] = [];
  for (const p of parts) {
    if (p === "") continue;
    const prev = out[out.length - 1];
    if (typeof p === "string" && typeof prev === "string") out[out.length - 1] = prev + p;
    else out.push(p);
  }
  return out;
}

/** Düz metin: kartlar "Maça 10", renkler "Maça". */
export function toPlain(segments: readonly Segment[]): string {
  return segments.map((p) => (typeof p === "string" ? p : "card" in p ? cardName(p.card) : strings.suits[p.suit])).join("");
}

function upperFirst(text: string): string {
  return text.charAt(0).toLocaleUpperCase("tr") + text.slice(1);
}

function capitalize(segments: Segment[]): Segment[] {
  const first = segments[0];
  if (typeof first === "string" && first.length > 0) {
    segments[0] = upperFirst(first);
  }
  return segments;
}

type PenaltyContract = keyof typeof strings.penaltyNames;
const penaltyName = (contract: ContractKind) => strings.penaltyNames[contract as PenaltyContract] ?? "";

/** Uzun gerekçe (Neden? paneli). `names` koltuk sırasıyla oyuncu adları. */
export function longReason(reason: Reason, names: readonly string[]): Segment[] {
  const t = c.long;
  switch (reason.code) {
    case "FORCED":
      return fill(t.FORCED, { card: { card: reason.card } });
    case "WONT_WIN_TRICK":
      return fill(t.WONT_WIN_TRICK, { card: { card: reason.card }, highest: { card: reason.highest } });
    case "WINS_TRICK":
      return fill(t.WINS_TRICK, { card: { card: reason.card } });
    case "MAY_WIN_TRICK":
      return fill(t.MAY_WIN_TRICK, { card: { card: reason.card }, chance: reason.chance });
    case "TAKES_PENALTY":
      return fill(t.TAKES_PENALTY, {
        penalty: format(strings.penaltyCounts[reason.contract as PenaltyContract] ?? "{n}", { n: reason.count }),
      });
    case "NEXT_PLAYER_MAY_DUMP": {
      const params = {
        name: names[reason.seat] ?? "",
        suit: { suit: reason.suit },
        // Şablonda cümle başında: "Maçası yoksa …".
        possessive: upperFirst(strings.suitForms.possessive[reason.suit]),
        penalty: penaltyName(reason.contract),
      };
      const template = reason.known ? t.DUMP_KNOWN : reason.forced ? t.DUMP_FORCED : t.DUMP_OPTIONAL;
      return capitalize(fill(template, params));
    }
    case "SHED_HIGH_CARD":
      return fill(t.SHED_HIGH_CARD, { myAccusative: strings.suitForms.myAccusative[suitOf(reason.card)] });
    case "KEEPS_HIGH_CARD":
      return fill(t.KEEPS_HIGH_CARD, { card: { card: reason.card }, kept: { card: reason.kept } });
    case "WASTES_LOW_CARD":
      return fill(t.WASTES_LOW_CARD, { card: { card: reason.card } });
    case "DUMPS_PENALTY":
      return fill(t.DUMPS_PENALTY, { card: { card: reason.card } });
    case "DISCARDS":
      return fill(t.DISCARDS, { card: { card: reason.card } });
    case "RUFFS":
      return fill(t.RUFFS, { card: { card: reason.card } });
    case "DRAWS_TRUMPS":
      return fill(t.DRAWS_TRUMPS, {});
    case "LEAD_SAFE":
      return fill(t.LEAD_SAFE, { card: { card: reason.card }, chance: reason.chance });
    case "LEAD_WINS":
      return fill(t.LEAD_WINS, { card: { card: reason.card }, chance: reason.chance });
    case "PLAYER_VOID": {
      const template =
        reason.why === "didNotFollow"
          ? t.VOID_DID_NOT_FOLLOW
          : reason.why === "noPenaltyDiscard"
            ? t.VOID_NO_PENALTY
            : reason.why === "noTrumpRuff"
              ? t.VOID_NO_TRUMP
              : reason.why === "ledOnlySuit"
                ? t.VOID_LED_ONLY
                : t.VOID_OTHER;
      return fill(template, { name: names[reason.seat] ?? "", suit: { suit: reason.suit }, card: { card: reason.card }, trick: reason.trickIndex + 1 });
    }
    case "TRUMP_STRONG":
      return fill(t.TRUMP_STRONG, {
        suit: { suit: reason.suit },
        length: reason.length,
        honors: reason.honors.length > 0 ? `, ${reason.honors.map(rankLabel).join(" ")}` : "",
      });
    case "LOW_PENALTY":
      return fill(t.LOW_PENALTY, { contract: contractName(reason.contract), expected: formatScore(reason.expected) });
  }
}

/** Kısa gerekçe (seçenek listesi, balon). */
export function shortReason(reason: Reason, names: readonly string[]): Segment[] {
  const t = c.short;
  switch (reason.code) {
    case "MAY_WIN_TRICK":
      return fill(t.MAY_WIN_TRICK, { chance: reason.chance });
    case "NEXT_PLAYER_MAY_DUMP":
      return fill(t.NEXT_PLAYER_MAY_DUMP, { name: names[reason.seat] ?? "", penalty: penaltyName(reason.contract) });
    case "SHED_HIGH_CARD":
      return fill(t.SHED_HIGH_CARD, { mine: strings.suitForms.mine[suitOf(reason.card)] });
    case "KEEPS_HIGH_CARD":
      return fill(t.KEEPS_HIGH_CARD, { kept: { card: reason.kept } });
    case "DISCARDS":
      return fill(t.DISCARDS, { card: { card: reason.card } });
    case "PLAYER_VOID":
      return fill(t.PLAYER_VOID, { name: names[reason.seat] ?? "", suit: { suit: reason.suit } });
    case "TRUMP_STRONG":
      return fill(t.TRUMP_STRONG, { suit: { suit: reason.suit }, length: reason.length });
    case "LOW_PENALTY":
      return fill(t.LOW_PENALTY, { expected: formatScore(reason.expected) });
    default:
      return [t[reason.code]];
  }
}

/** Bir seçeneğin kısa özeti: ilk `max` gerekçe, virgülle ("Eli almaz, büyük maçan elden çıkar"). */
export function shortSummary(reasons: readonly Reason[], names: readonly string[], max = 2): Segment[] {
  const parts: Segment[] = [];
  reasons.slice(0, max).forEach((r, i) => {
    if (i > 0) parts.push(", ");
    parts.push(...shortReason(r, names));
  });
  return capitalize(merge(parts));
}

/** Uzun gerekçeler, tekrarsız (Neden? paneli maddeleri). */
export function longReasons(reasons: readonly Reason[], names: readonly string[]): Segment[][] {
  const seen = new Set<string>();
  const out: Segment[][] = [];
  for (const r of reasons) {
    const text = longReason(r, names);
    const key = toPlain(text);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

/** "♠10'u oyna" için belirtme hâli eki. */
export function accusativeSuffix(card: CardId): string {
  return strings.rankAccusative[String(rankOf(card)) as keyof typeof strings.rankAccusative];
}
