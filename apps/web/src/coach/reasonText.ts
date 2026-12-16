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

/** Eşitlikte seçilen kartın gerekçesi oyunun amacına göre: kozda eli almak, El Almaz'da ve Son İki'de eli almamak, cezalı kartlı oyunlarda ceza yememek. */
function tieBreakKey(contract: ContractKind): "AIM_TIEBREAK_WIN" | "AIM_TIEBREAK_AVOID" | "AIM_TIEBREAK_PENALTY" {
  if (contract === "koz") return "AIM_TIEBREAK_WIN";
  return contract === "elAlmaz" || contract === "sonIki" ? "AIM_TIEBREAK_AVOID" : "AIM_TIEBREAK_PENALTY";
}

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
const penaltyCount = (contract: ContractKind, n: number) => format(strings.penaltyCounts[contract as PenaltyContract] ?? "{n}", { n });
const cardSeg = (card: CardId): Segment => ({ card });

/** Cümleleri boşlukla birleştirir. */
function sentences(...parts: Segment[][]): Segment[] {
  return merge(parts.flatMap((p, i) => (i > 0 ? [" ", ...p] : p)));
}

/** Eski bir kayıttan gelen bilinmeyen kod: metin yok (çökmez). */
function unknownReason(_reason: never): Segment[] {
  return [];
}

/** Uzun gerekçe (Neden? paneli). `names` koltuk sırasıyla oyuncu adları. */
export function longReason(reason: Reason, names: readonly string[]): Segment[] {
  const t = c.long;
  const name = (seat: number) => names[seat] ?? "";
  switch (reason.code) {
    case "FORCED":
      return fill(t.FORCED, { card: cardSeg(reason.card) });
    case "ALL_EQUIVALENT":
      return fill(t.ALL_EQUIVALENT, {});
    case "WONT_WIN_TRICK":
      return fill(t.WONT_WIN_TRICK, { card: cardSeg(reason.card), highest: cardSeg(reason.highest) });
    case "OVERTAKEN":
      return fill(t.OVERTAKEN, { card: cardSeg(reason.card) });
    case "WINS_TRICK":
      return reason.certain
        ? fill(t.WINS_TRICK, { card: cardSeg(reason.card) })
        : fill(t.WINS_TRICK_LIKELY, { card: cardSeg(reason.card), chance: reason.chance });
    case "MAY_WIN_TRICK":
      return fill(t.MAY_WIN_TRICK, { card: cardSeg(reason.card), chance: reason.chance });
    case "TAKES_PENALTY": {
      const penalty = penaltyCount(reason.contract, reason.count);
      if (!reason.own) return fill(t.TAKES_PENALTY, { penalty });
      if (reason.count <= 1) return fill(t.TAKES_OWN_PENALTY, { card: cardSeg(reason.card) });
      return fill(t.TAKES_PENALTY_WITH_OWN, { card: cardSeg(reason.card), penalty });
    }
    case "PENALTY_RISK":
      return fill(t.PENALTY_RISK, { chance: reason.chance });
    case "NEXT_PLAYER_MAY_DUMP": {
      const params = {
        name: name(reason.seat),
        suit: { suit: reason.suit },
        // Şablonda cümle başında: "Maçası yoksa …".
        possessive: upperFirst(strings.suitForms.possessive[reason.suit]),
        penalty: penaltyName(reason.contract),
      };
      const template = reason.known ? t.DUMP_KNOWN : reason.forced ? t.DUMP_FORCED : t.DUMP_OPTIONAL;
      return sentences(capitalize(fill(template, params)), fill(t.DUMP_CHANCE, { chance: reason.chance }));
    }
    case "DUMP_AVOIDED":
      return fill(t.DUMP_AVOIDED, { name: name(reason.seat), penalty: penaltyName(reason.contract) });
    case "CLEAN_TRICK":
      if (reason.contract === "sonIki") return fill(t.CLEAN_TRICK_SON_IKI, {});
      return reason.lead ? fill(t.CLEAN_TRICK_LEAD, { chance: reason.chance }) : fill(t.CLEAN_TRICK, {});
    case "SHED_HIGH_CARD":
      return fill(t.SHED_HIGH_CARD, { myAccusative: strings.suitForms.myAccusative[suitOf(reason.card)] });
    case "KEEPS_LOW_CARDS":
      return fill(t.KEEPS_LOW_CARDS, {});
    case "KEEPS_HIGH_CARD":
      return fill(reason.keptPenalty ? t.KEEPS_PENALTY_CARD : t.KEEPS_HIGH_CARD, { kept: cardSeg(reason.kept) });
    case "WASTES_LOW_CARD":
      return fill(t.WASTES_LOW_CARD, { card: cardSeg(reason.card) });
    case "SAVES_HIGH_CARD":
      return fill(t.SAVES_HIGH_CARD, {});
    case "WASTES_HIGH_CARD":
      return reason.lower === null
        ? fill(t.WASTES_BOSS_CARD, { card: cardSeg(reason.card) })
        : fill(t.WASTES_HIGH_CARD, { card: cardSeg(reason.card), lower: cardSeg(reason.lower) });
    case "CHEAPEST_WIN":
      return fill(t.CHEAPEST_WIN, {});
    case "OVERKILL":
      return fill(t.OVERKILL, { card: cardSeg(reason.card), lower: cardSeg(reason.lower) });
    case "DUMPS_PENALTY":
      return fill(t.DUMPS_PENALTY, { card: cardSeg(reason.card) });
    case "DISCARDS":
      return fill(t.DISCARDS, { card: cardSeg(reason.card) });
    case "RUFFS":
      return fill(t.RUFFS, { card: cardSeg(reason.card) });
    case "DRAWS_TRUMPS":
      return fill(t.DRAWS_TRUMPS, {});
    case "LEAD_SAFE":
      return fill(t.LEAD_SAFE, { card: cardSeg(reason.card), chance: reason.chance });
    case "LEAD_WINS":
      return fill(t.LEAD_WINS, { card: cardSeg(reason.card), chance: reason.chance });
    case "WINS_LATER_ANYWAY": {
      const card = cardSeg(reason.card);
      if (reason.contract === "elAlmaz" || reason.contract === "sonIki") {
        return fill(t.WINS_LATER_EXIT, { card, instead: cardSeg(reason.instead), chance: reason.chance });
      }
      const params = { card, chance: reason.chance, later: Math.abs(reason.later), now: Math.abs(reason.now) };
      return fill(reason.now === 0 ? t.WINS_LATER_CLEAN : t.WINS_LATER_COSTLIER, params);
    }
    case "KEEPS_WINNER":
      return fill(t.KEEPS_WINNER, { card: cardSeg(reason.card), chance: reason.chance });
    case "AIM_TIEBREAK":
      return [t[tieBreakKey(reason.contract)]];
    case "EXPECTED": {
      const expected = formatScore(reason.expected);
      if (reason.alt === null || reason.altExpected === null) return fill(t.EXPECTED, { expected });
      const alt = cardSeg(reason.alt);
      const head = fill(t.EXPECTED_ALT, { expected, alt, altExpected: formatScore(reason.altExpected) });
      return reason.close ? sentences(head, fill(t.EXPECTED_CLOSE, { alt })) : head;
    }
    case "PLAYER_VOID": {
      const params = { name: name(reason.seat), suit: { suit: reason.suit } };
      if (reason.why === "counted" || reason.card === null) return fill(t.VOID_COUNTED, params);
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
      return fill(template, { ...params, card: cardSeg(reason.card), trick: reason.trickIndex + 1 });
    }
    case "TRUMP_STRONG":
      return fill(t.TRUMP_STRONG, {
        suit: { suit: reason.suit },
        length: reason.length,
        honors: reason.honors.length > 0 ? `, ${reason.honors.map(rankLabel).join(" ")}` : "",
      });
    case "CONTRACT_VALUE":
      return fill(t.CONTRACT_VALUE, {
        contract: contractName(reason.contract, reason.trump),
        expected: formatScore(reason.expected),
        fair: formatScore(reason.fair),
      });
    case "CLOSE_CONTRACT":
      return fill(t.CLOSE_CONTRACT, { contract: contractName(reason.contract, reason.trump) });
    default:
      return unknownReason(reason);
  }
}

/** Kısa gerekçe (seçenek listesi, balon). */
export function shortReason(reason: Reason, names: readonly string[]): Segment[] {
  const t = c.short;
  const name = (seat: number) => names[seat] ?? "";
  switch (reason.code) {
    case "WINS_TRICK":
      return reason.certain ? [t.WINS_TRICK] : fill(t.WINS_TRICK_LIKELY, { chance: reason.chance });
    case "MAY_WIN_TRICK":
      return fill(t.MAY_WIN_TRICK, { chance: reason.chance });
    case "TAKES_PENALTY":
      if (!reason.own) return [t.TAKES_PENALTY];
      return reason.count <= 1 ? [t.TAKES_OWN_PENALTY] : fill(t.TAKES_PENALTY_WITH_OWN, { penalty: penaltyCount(reason.contract, reason.count) });
    case "PENALTY_RISK":
      return fill(t.PENALTY_RISK, { chance: reason.chance });
    case "NEXT_PLAYER_MAY_DUMP":
      return fill(t.NEXT_PLAYER_MAY_DUMP, { name: name(reason.seat), penalty: penaltyName(reason.contract), chance: reason.chance });
    case "DUMP_AVOIDED":
      return fill(t.DUMP_AVOIDED, { name: name(reason.seat), penalty: penaltyName(reason.contract) });
    case "CLEAN_TRICK":
      return [reason.contract === "sonIki" ? t.CLEAN_TRICK_SON_IKI : reason.lead ? t.CLEAN_TRICK_LEAD : t.CLEAN_TRICK];
    case "SHED_HIGH_CARD":
      return fill(t.SHED_HIGH_CARD, { mine: strings.suitForms.mine[suitOf(reason.card)] });
    case "KEEPS_HIGH_CARD":
      return fill(t.KEEPS_HIGH_CARD, { kept: cardSeg(reason.kept) });
    case "WASTES_HIGH_CARD":
      return fill(t.WASTES_HIGH_CARD, { card: cardSeg(reason.card) });
    case "OVERKILL":
      return fill(t.OVERKILL, { lower: cardSeg(reason.lower) });
    case "DISCARDS":
      return fill(t.DISCARDS, { card: cardSeg(reason.card) });
    case "WINS_LATER_ANYWAY": {
      const card = cardSeg(reason.card);
      if (reason.contract === "elAlmaz" || reason.contract === "sonIki") return fill(t.WINS_LATER_EXIT, { card });
      return fill(reason.now === 0 ? t.WINS_LATER_CLEAN : t.WINS_LATER_COSTLIER, { card });
    }
    case "KEEPS_WINNER":
      return fill(t.KEEPS_WINNER, { card: cardSeg(reason.card) });
    case "AIM_TIEBREAK":
      return [t[tieBreakKey(reason.contract)]];
    case "EXPECTED":
      if (reason.alt === null || reason.altExpected === null) return [reason.contract === "koz" ? t.EXPECTED_KOZ : t.EXPECTED];
      return fill(t.EXPECTED_ALT, { expected: formatScore(reason.expected), alt: cardSeg(reason.alt), altExpected: formatScore(reason.altExpected) });
    case "PLAYER_VOID":
      return fill(t.PLAYER_VOID, { name: name(reason.seat), suit: { suit: reason.suit } });
    case "TRUMP_STRONG":
      return fill(t.TRUMP_STRONG, { suit: { suit: reason.suit }, length: reason.length });
    case "CONTRACT_VALUE":
      return fill(t.CONTRACT_VALUE, { expected: formatScore(reason.expected) });
    case "CLOSE_CONTRACT":
      return fill(t.CLOSE_CONTRACT, { contract: contractName(reason.contract, reason.trump) });
    case "FORCED":
    case "ALL_EQUIVALENT":
    case "WONT_WIN_TRICK":
    case "OVERTAKEN":
    case "KEEPS_LOW_CARDS":
    case "WASTES_LOW_CARD":
    case "SAVES_HIGH_CARD":
    case "CHEAPEST_WIN":
    case "DUMPS_PENALTY":
    case "RUFFS":
    case "DRAWS_TRUMPS":
    case "LEAD_SAFE":
    case "LEAD_WINS":
      return [t[reason.code]];
    default:
      return unknownReason(reason);
  }
}

/** Bir seçeneğin kısa özeti: ilk `max` gerekçe, virgülle ("Eli almaz, büyük maçan elden çıkar"). */
export function shortSummary(reasons: readonly Reason[], names: readonly string[], max = 2): Segment[] {
  const parts: Segment[] = [];
  reasons
    .map((r) => shortReason(r, names))
    .filter((p) => p.length > 0)
    .slice(0, max)
    .forEach((p, i) => {
      if (i > 0) parts.push(", ");
      parts.push(...p);
    });
  return capitalize(merge(parts));
}

/** Uzun gerekçeler, tekrarsız (Neden? paneli maddeleri). */
export function longReasons(reasons: readonly Reason[], names: readonly string[]): Segment[][] {
  const seen = new Set<string>();
  const out: Segment[][] = [];
  for (const r of reasons) {
    const text = longReason(r, names);
    if (text.length === 0) continue;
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
