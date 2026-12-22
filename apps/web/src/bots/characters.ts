/**
 * Bilgisayar rakiplerinin kahvehane karakterleri (testçi önerisi, 23.12.2026). Her seviyede üç karakter:
 * maç başlarken masaya o seviyenin karakterleri oturur. Karakterin tavrı tepkilerin tonunu ve sıklığını,
 * temposu hamle hızını belirler; oyun gücü yalnız seviyeden gelir (karakter kural ya da gizli bilgi değiştirmez).
 *
 * Saf veri: adlar, lakaplar ve açıklamalar `i18n/tr.ts` → `characters` (bu dosya bot iş parçacığına da girer).
 * Adlar uydurma; gerçek bir kişiye benzetilmez.
 */
import type { Level } from "@king/games";
import type { Tone } from "../reactions/catalog";

export const CHARACTER_IDS = ["sabri", "gul", "hasmet", "riza", "nezih", "sevim", "cemile", "kazim", "fehmi"] as const;
export type CharacterId = (typeof CHARACTER_IDS)[number];

export interface Character {
  readonly id: CharacterId;
  readonly level: Level;
  /** Tepkilerin tonu: tatlı, gaz veren ya da hafif iğneleyici. */
  readonly tone: Tone;
  /** Tepki sıklığı katsayısı (1 ortalama; 0,4 az konuşur, 1,6 laf ebesi). */
  readonly chatty: number;
  /** Hamle bekleme katsayısı (1 ortalama; küçük hızlı, büyük ağır). */
  readonly tempo: number;
  /** Plakadaki yuvarlağın zemini (koyu yazıyla okunur açık renk). */
  readonly color: string;
}

export const CHARACTERS: Readonly<Record<CharacterId, Character>> = {
  sabri: { id: "sabri", level: "hard", tone: "hype", chatty: 1.2, tempo: 0.8, color: "#f6c9a8" },
  gul: { id: "gul", level: "hard", tone: "sweet", chatty: 0.4, tempo: 1, color: "#d9cdf2" },
  hasmet: { id: "hasmet", level: "hard", tone: "tease", chatty: 1, tempo: 1.15, color: "#cfe0c3" },
  riza: { id: "riza", level: "medium", tone: "sweet", chatty: 0.6, tempo: 1.2, color: "#c8dcef" },
  nezih: { id: "nezih", level: "medium", tone: "tease", chatty: 1.6, tempo: 1, color: "#f2d38f" },
  sevim: { id: "sevim", level: "medium", tone: "hype", chatty: 0.9, tempo: 1.1, color: "#f3c3cf" },
  cemile: { id: "cemile", level: "easy", tone: "sweet", chatty: 1.3, tempo: 1, color: "#f7d9b5" },
  kazim: { id: "kazim", level: "easy", tone: "hype", chatty: 1.1, tempo: 0.85, color: "#bfe3dc" },
  fehmi: { id: "fehmi", level: "easy", tone: "tease", chatty: 0.7, tempo: 1.25, color: "#e3d8c4" },
};

export const isCharacterId = (id: unknown): id is CharacterId => typeof id === "string" && (CHARACTER_IDS as readonly string[]).includes(id);

const ORDER: readonly Level[] = ["easy", "medium", "hard"];

/** Seviyenin karakterleri; yetmezse yakın seviyelerden tamamlanır (önce bir alt, sonra bir üst). */
function poolFor(level: Level): CharacterId[] {
  const at = ORDER.indexOf(level);
  const near = [at, at - 1, at + 1, at - 2, at + 2].filter((i) => i >= 0 && i < ORDER.length);
  return near.flatMap((i) => CHARACTER_IDS.filter((id) => CHARACTERS[id].level === ORDER[i]));
}

/** Masaya oturacak karakterler (rakip koltukları sırasıyla); aynı seviyedekiler karışık sırayla, tekrar yok. */
export function pickCast(levels: readonly Level[], rand: () => number): CharacterId[] {
  const taken = new Set<CharacterId>();
  return levels.map((level) => {
    const pool = poolFor(level).filter((id) => !taken.has(id));
    const own = pool.filter((id) => CHARACTERS[id].level === level);
    const from = own.length > 0 ? own : pool;
    const id = from[Math.floor(rand() * from.length)] ?? CHARACTER_IDS[0];
    taken.add(id);
    return id;
  });
}

/** Tohumdan karakter seçimi (dağıtımın tohumundan türer: masanın rastgele sırası kaymaz, aynı tohum aynı masa). */
export function castFor(levels: readonly Level[], seed: number): CharacterId[] {
  let a = (seed ^ 0x9e3779b9) >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return pickCast(levels, rand);
}
