import type { ReactionId } from "@king/protocol";
import { reactionDef, type Tone } from "./catalog";

/**
 * Bot tepkileri: masadaki bir an (büyük olay, el sonu, oyun sonu, yavaş oyuncu, insanın tepkisi)
 * için tek bot tepkisi ya da hiçbiri. Saf: rastgelelik anın anahtarından türer, böylece çevrimiçi
 * masada her istemci aynı botun aynı tepkisini görür.
 */
export type MomentKind = "big" | "round" | "over" | "slow" | "reply";

export interface Moment {
  /** Ana özgü anahtar (aynı an iki kez tetiklenmez, tohum da budur). */
  readonly key: string;
  readonly kind: MomentKind;
  /** Anın sahibi: büyük olayı yapan, yavaş kalan ya da tepki gönderen. El ve oyun sonunda kullanılmaz. */
  readonly seat: number;
  /** El ve oyun sonunda kazananlar. */
  readonly winners?: readonly number[];
  /** "reply": insanın gönderdiği tepki. */
  readonly r?: ReactionId;
}

export interface BotReaction {
  readonly seat: number;
  readonly r: ReactionId;
  /** Andan sonra bekleme (ms): bot "düşünüp" cevap verir. */
  readonly delay: number;
}

/** Bir anın tepki alma olasılığı. El sonunda düşük: botların ortalama 3-4 elde bir tepkisi olur. */
export const CHANCE: Record<MomentKind, number> = { big: 0.5, round: 0.3, over: 0.7, slow: 0.5, reply: 0.35 };
export const MIN_DELAY = 600;
export const MAX_DELAY = 1400;

const TONES: readonly Tone[] = ["sweet", "hype", "tease"];

/** Botun tavrı koltuğuna göre sabit: biri tatlı, biri gaz veren, biri hafif iğneleyici. */
export function toneOf(seat: number): Tone {
  return TONES[seat % TONES.length]!;
}

type Pools = Record<Tone, readonly ReactionId[]>;

/** "self": an botun kendisiyle ilgili (büyük olayı o yaptı, eli o kazandı); "other": başkasıyla. */
const POOLS: Record<"big" | "round" | "over", { self: Pools; other: Pools }> & { slow: Pools; reply: Record<Tone, Pools> } = {
  big: {
    self: { sweet: ["e-ter", "e-parti"], hype: ["s-bomba", "s-ates", "e-ates", "p-benim"], tease: ["e-rahat", "e-sus"] },
    other: { sweet: ["s-alkis", "s-helal", "s-tebrik", "s-vaybe", "p-eline-saglik"], hype: ["p-usta", "s-yuru", "p-atak"], tease: ["p-acemi", "p-hesapta-yok", "s-yokartik", "s-sansli"] },
  },
  round: {
    self: { sweet: ["e-ter", "s-ucuz", "e-gul"], hype: ["p-benim", "p-form", "s-keyif", "s-ates", "p-bugun-benimle"], tease: ["e-rahat", "e-sus", "p-bugun-benimle"] },
    other: { sweet: ["p-eline-saglik", "s-helal", "s-agla", "s-bulut"], hype: ["p-atak", "s-bitmedi", "s-sigorta", "s-duvar"], tease: ["p-acemi", "p-sans", "s-tukur", "p-hesapta-yok"] },
  },
  over: {
    self: { sweet: ["p-iyi-oyun", "e-parti", "e-kalp"], hype: ["s-kupa", "e-parti", "p-form"], tease: ["s-kupa", "e-rahat", "p-bugun-benimle"] },
    other: { sweet: ["p-iyi-oyun", "p-bir-el", "s-tebrik", "s-kral"], hype: ["p-rovans", "p-bir-el", "s-bitmedi"], tease: ["p-rovans", "p-sans", "p-acemi"] },
  },
  slow: { sweet: ["s-cay", "e-cay", "e-dusun"], hype: ["s-saat", "e-kaplumbaga"], tease: ["s-uyuma", "s-tespih", "p-uyuma", "p-cay-soyle", "p-sabir", "e-uyku"] },
  /** Gelen tepkinin tonuna göre, botun tavrıyla cevap. */
  reply: {
    sweet: { sweet: ["e-kalp", "e-ok", "e-cay", "e-gul"], hype: ["e-ok", "e-rahat"], tease: ["e-gul", "e-rahat"] },
    hype: { sweet: ["e-gul", "e-sok", "e-dua"], hype: ["p-atak", "e-ates", "e-rahat"], tease: ["p-acemi", "p-sabir", "e-sus", "e-gul"] },
    tease: { sweet: ["e-ter", "e-gul", "p-caylar"], hype: ["p-atak", "e-rahat", "p-benim"], tease: ["p-sabir", "e-sus", "e-rahat"] },
  },
};

/** Anahtardan tohumlu rastgele sayı üreteci (mulberry32). */
export function seeded(key: string): () => number {
  let h = 1779033703 ^ key.length;
  for (let i = 0; i < key.length; i++) {
    h = Math.imul(h ^ key.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(items: readonly T[], rand: () => number): T {
  return items[Math.floor(rand() * items.length)]!;
}

/** Botun karakteri: tepki tonu ve sıklığı (bots/characters.ts). */
export interface Persona {
  readonly tone: Tone;
  /** 1 ortalama; laf ebesi 1,6, sessiz 0,4. */
  readonly chatty: number;
}

/** Ağırlıklı seçim (sıklık katsayısıyla). */
function pickWeighted(items: readonly number[], weight: (item: number) => number, rand: () => number): number {
  const total = items.reduce((n, item) => n + weight(item), 0);
  let r = rand() * total;
  for (const item of items) {
    r -= weight(item);
    if (r < 0) return item;
  }
  return items[items.length - 1]!;
}

/**
 * Anın bot tepkisi; `bots` tepki verebilecek koltuklar. Çoğu anda tepki yoktur (`CHANCE`).
 * `persona` verilirse (karakterli bot) ton karakterden gelir; konuşkan karakterler daha sık, sessizler seyrek
 * tepki verir. Verilmezse ton koltuğa göre (`toneOf`).
 */
export function botReaction(moment: Moment, bots: readonly number[], persona?: (seat: number) => Persona | null): BotReaction | null {
  const rand = seeded(moment.key);
  const eligible = moment.kind === "slow" || moment.kind === "reply" ? bots.filter((b) => b !== moment.seat) : bots;
  const chatty = (seat: number) => persona?.(seat)?.chatty ?? 1;
  const mood = eligible.length === 0 ? 1 : eligible.reduce((n, b) => n + chatty(b), 0) / eligible.length;
  if (rand() >= Math.min(0.95, CHANCE[moment.kind] * mood)) return null;
  if (eligible.length === 0) return null;
  const seat = persona ? pickWeighted(eligible, chatty, rand) : pick(eligible, rand);
  const tone = persona?.(seat)?.tone ?? toneOf(seat);
  let pool: readonly ReactionId[];
  switch (moment.kind) {
    case "slow":
      pool = POOLS.slow[tone];
      break;
    case "reply":
      if (moment.r === undefined) return null;
      pool = POOLS.reply[reactionDef(moment.r).tone][tone];
      break;
    case "big":
      pool = POOLS.big[seat === moment.seat ? "self" : "other"][tone];
      break;
    default:
      pool = POOLS[moment.kind][(moment.winners ?? []).includes(seat) ? "self" : "other"][tone];
  }
  const r = pick(pool, rand);
  const delay = Math.round(MIN_DELAY + rand() * (MAX_DELAY - MIN_DELAY));
  return { seat, r, delay };
}
