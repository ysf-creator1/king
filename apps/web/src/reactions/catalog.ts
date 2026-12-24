import { REACTION_IDS, type ReactionId } from "@king/protocol";
import { gameInfo, type GameId } from "../games/catalog";
import { strings } from "../i18n";

/** Tepkinin türü: kendi çizimimiz (animasyonlu), sistem emojisi ya da hazır laf. */
export type ReactionKind = "sticker" | "emoji" | "phrase";
/** Ton: tatlı, gaz veren, hafif iğneleyici. Botların tavrı da bu üçünden biridir. */
export type Tone = "sweet" | "hype" | "tease";

/** Animasyonların paneldeki sekmesi: kendine kızma, tebrik, keyif, takılma. */
export const GROUPS = ["of", "helal", "keyif", "takil"] as const;
export type ReactionGroup = (typeof GROUPS)[number];
/** Yazının harf harf hareketi (reactionArt.css). */
export type TextFx = "quake" | "drip" | "hop" | "shine" | "boom" | "dash" | "fire";

interface Look {
  readonly tone: Tone;
  /** Yalnız emojilerde: gösterilen karakter. */
  readonly emoji?: string;
  readonly group?: ReactionGroup;
  readonly fx?: TextFx;
  /** Çizim dururken gösterilen an (0–1). */
  readonly pose?: number;
}

export interface ReactionDef extends Look {
  readonly id: ReactionId;
  readonly kind: ReactionKind;
  readonly fx: TextFx;
}

const KIND: Record<string, ReactionKind> = { s: "sticker", e: "emoji", p: "phrase" };

/** Kimlik → ton ve emoji. Metinler `strings.reactions` içinde. */
const DEFS: Record<ReactionId, Look> = {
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
  "s-duvar": { tone: "sweet", group: "of", fx: "quake", pose: 0.52 },
  "s-sigorta": { tone: "hype", group: "of", fx: "quake", pose: 0.57 },
  "s-tukur": { tone: "tease", group: "of", fx: "quake", pose: 0.62 },
  "s-tokat": { tone: "sweet", group: "of", fx: "drip", pose: 0.31 },
  "s-bulut": { tone: "sweet", group: "of", fx: "drip", pose: 0.3 },
  "s-agla": { tone: "sweet", group: "of", fx: "drip", pose: 0.6 },
  "s-bittim": { tone: "sweet", group: "of", fx: "drip", pose: 0.62 },
  "s-helal": { tone: "sweet", group: "helal", fx: "shine", pose: 0.47 },
  "s-tebrik": { tone: "sweet", group: "helal", fx: "hop", pose: 0.3 },
  "s-vaybe": { tone: "sweet", group: "helal", fx: "boom", pose: 0.5 },
  "s-yuru": { tone: "hype", group: "helal", fx: "dash", pose: 0.5 },
  "s-sansli": { tone: "tease", group: "helal", fx: "hop", pose: 0.68 },
  "s-kral": { tone: "sweet", group: "helal", fx: "shine", pose: 0.6 },
  "s-nazar": { tone: "sweet", group: "helal", fx: "shine", pose: 0.5 },
  "s-yokartik": { tone: "tease", group: "helal", fx: "boom", pose: 0.55 },
  "s-keyif": { tone: "hype", group: "keyif", fx: "hop", pose: 0.4 },
  "s-bitmedi": { tone: "hype", group: "keyif", fx: "fire", pose: 0.5 },
  "s-ucuz": { tone: "sweet", group: "keyif", fx: "drip", pose: 0.3 },
  "p-helal": { tone: "sweet", fx: "shine" },
  "p-tebrikler": { tone: "sweet", fx: "hop" },
  "p-vay-be": { tone: "sweet", fx: "boom" },
  "p-yuru-be": { tone: "hype", fx: "dash" },
  "p-sapka": { tone: "sweet", fx: "shine" },
  "p-hak-ettin": { tone: "sweet", fx: "hop" },
  "p-guzel-hamle": { tone: "sweet", fx: "shine" },
  "p-yok-artik": { tone: "tease", fx: "boom" },
  "p-sanslisin": { tone: "tease", fx: "hop" },
  "p-tukureyim": { tone: "tease", fx: "quake" },
  "p-kahretsin": { tone: "hype", fx: "quake" },
  "p-elim-kirilsaydi": { tone: "sweet", fx: "quake" },
  "p-ne-yaptim": { tone: "sweet", fx: "drip" },
  "p-gelmiyor": { tone: "sweet", fx: "drip" },
  "p-bu-kadar": { tone: "sweet", fx: "drip" },
  "p-bitmedi": { tone: "hype", fx: "fire" },
  "p-simdi-izle": { tone: "hype", fx: "fire" },
  "p-ucuz": { tone: "sweet", fx: "hop" },
};

/** Kendi hareketi olmayan (eski) yazılar tonuna göre oynar. */
const TONE_FX: Record<Tone, TextFx> = { sweet: "hop", hype: "fire", tease: "quake" };

export const REACTIONS: readonly ReactionDef[] = REACTION_IDS.map((id) => ({ id, kind: KIND[id[0]!]!, fx: TONE_FX[DEFS[id].tone], ...DEFS[id] }));

const BY_ID = new Map(REACTIONS.map((r) => [r.id, r]));

export function reactionDef(id: ReactionId): ReactionDef {
  return BY_ID.get(id)!;
}

export function reactionsOf(kind: ReactionKind): readonly ReactionDef[] {
  return REACTIONS.filter((r) => r.kind === kind);
}

export function stickersOf(group: ReactionGroup): readonly ReactionDef[] {
  return REACTIONS.filter((r) => r.kind === "sticker" && (r.group ?? "takil") === group);
}

/** Tepkinin yazısı: lafın kendisi, çıkartmanın altında oynayan yazı, emojide ekran okuyucu adı. Bazı laflar oyuna göre değişir ("Zarlar bugün benimle"). */
export function reactionText(id: ReactionId, game: GameId): string {
  const r = strings.reactions;
  if (id === "p-bugun-benimle") return r.todayMine[game === "dama" || game === "satranc" ? "moves" : gameInfo(game).section];
  if (id.startsWith("p-")) return (r.phrases as Record<string, string>)[id]!;
  if (id.startsWith("s-")) return (r.stickers as Record<string, string>)[id]!;
  return (r.emojis as Record<string, string>)[id]!;
}
