import { REACTION_IDS, type ReactionId } from "@king/protocol";
import { gameInfo, type GameId } from "../games/catalog";
import { strings } from "../i18n";

/** Tepkinin türü: kendi çizimimiz (animasyonlu), sistem emojisi ya da hazır laf. */
export type ReactionKind = "sticker" | "emoji" | "phrase";
/** Ton: tatlı, gaz veren, hafif iğneleyici. Botların tavrı da bu üçünden biridir. */
export type Tone = "sweet" | "hype" | "tease";

export interface ReactionDef {
  readonly id: ReactionId;
  readonly kind: ReactionKind;
  readonly tone: Tone;
  /** Yalnız emojilerde: gösterilen karakter. */
  readonly emoji?: string;
}

const KIND: Record<string, ReactionKind> = { s: "sticker", e: "emoji", p: "phrase" };

/** Kimlik → ton ve emoji. Metinler `strings.reactions` içinde. */
const DEFS: Record<ReactionId, { tone: Tone; emoji?: string }> = {
  "s-cay": { tone: "sweet" },
  "s-uyuma": { tone: "tease" },
  "s-ates": { tone: "hype" },
  "s-alkis": { tone: "sweet" },
  "s-tespih": { tone: "tease" },
  "s-saat": { tone: "tease" },
  "s-bomba": { tone: "hype" },
  "s-kupa": { tone: "hype" },
  "s-bayrak": { tone: "tease" },
  "s-kaplumbaga": { tone: "tease" },
  "s-ampul": { tone: "tease" },
  "s-ders": { tone: "tease" },
  "e-gul": { tone: "sweet", emoji: "😂" },
  "e-ter": { tone: "sweet", emoji: "😅" },
  "e-sok": { tone: "sweet", emoji: "😱" },
  "e-dusun": { tone: "sweet", emoji: "🤔" },
  "e-rahat": { tone: "hype", emoji: "😎" },
  "e-sus": { tone: "tease", emoji: "🤫" },
  "e-agla": { tone: "sweet", emoji: "😢" },
  "e-uyku": { tone: "tease", emoji: "😴" },
  "e-alkis": { tone: "sweet", emoji: "👏" },
  "e-ok": { tone: "sweet", emoji: "👍" },
  "e-dua": { tone: "sweet", emoji: "🙏" },
  "e-ates": { tone: "hype", emoji: "🔥" },
  "e-kalp": { tone: "sweet", emoji: "❤️" },
  "e-parti": { tone: "hype", emoji: "🎉" },
  "e-cay": { tone: "sweet", emoji: "☕" },
  "e-kaplumbaga": { tone: "tease", emoji: "🐢" },
  "p-eline-saglik": { tone: "sweet" },
  "p-caylar": { tone: "sweet" },
  "p-iyi-oyun": { tone: "sweet" },
  "p-sans": { tone: "sweet" },
  "p-bir-el": { tone: "sweet" },
  "p-iyi-oyunlar": { tone: "sweet" },
  "p-benim": { tone: "hype" },
  "p-atak": { tone: "hype" },
  "p-usta": { tone: "hype" },
  "p-form": { tone: "hype" },
  "p-rovans": { tone: "hype" },
  "p-bugun-benimle": { tone: "hype" },
  "p-uyuma": { tone: "tease" },
  "p-cay-soyle": { tone: "tease" },
  "p-acemi": { tone: "tease" },
  "p-kolay-gelsin": { tone: "tease" },
  "p-hesapta-yok": { tone: "tease" },
  "p-sabir": { tone: "tease" },
  "p-gozluk": { tone: "tease" },
  "p-yetis": { tone: "hype" },
  "p-bekle-gor": { tone: "hype" },
  "p-ezber": { tone: "hype" },
};

export const REACTIONS: readonly ReactionDef[] = REACTION_IDS.map((id) => ({ id, kind: KIND[id[0]!]!, ...DEFS[id] }));

const BY_ID = new Map(REACTIONS.map((r) => [r.id, r]));

export function reactionDef(id: ReactionId): ReactionDef {
  return BY_ID.get(id)!;
}

export function reactionsOf(kind: ReactionKind): readonly ReactionDef[] {
  return REACTIONS.filter((r) => r.kind === kind);
}

/** Tepkinin yazısı: lafın kendisi, çıkartmanın altında oynayan yazı, emojide ekran okuyucu adı. Bazı laflar oyuna göre değişir ("Zarlar bugün benimle"). */
export function reactionText(id: ReactionId, game: GameId): string {
  const r = strings.reactions;
  if (id === "p-bugun-benimle") return r.todayMine[game === "dama" || game === "satranc" ? "moves" : gameInfo(game).section];
  if (id.startsWith("p-")) return (r.phrases as Record<string, string>)[id]!;
  if (id.startsWith("s-")) return (r.stickers as Record<string, string>)[id]!;
  return (r.emojis as Record<string, string>)[id]!;
}
