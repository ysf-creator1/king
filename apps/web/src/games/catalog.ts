/**
 * Oyun kataloğu: menüdeki bölümler ve oyunlar tek yerde (docs/OYUNHANE.md). Adlar `i18n/tr.ts` → `games`.
 * Yeni oyun hazır olunca burada `ready: true` yapılır; menüde yeri ve "Yakında" yazısı buradan gelir.
 */
export const SECTION_IDS = ["cards", "tiles", "board", "words"] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export const GAME_IDS = [
  "batak",
  "king",
  "pisti",
  "pisYedili",
  "papazKimde",
  "ucBesSekiz",
  "okey",
  "yuzBir",
  "tavla",
  "turnuvaTavla",
  "kizTavlasi",
  "perisan",
  "dama",
  "satranc",
  "domino",
  "kastet",
  "kelimeDizme",
  "kelimeYarisi",
  "ucluBatak",
  "wordRace",
  // yeni-oyun: kimlik
] as const;
export type GameId = (typeof GAME_IDS)[number];

export interface GameInfo {
  readonly id: GameId;
  readonly section: SectionId;
  /** Oynanabiliyor mu (değilse menüde soluk ve "Yakında"). */
  readonly ready: boolean;
  /**
   * Pasif: kodu, kuralları ve testleri durur ama hiçbir listede görünmez ("Yakında"da da).
   * Geri açmak için `ready: true` yapıp bunu kaldırmak ve `e2e/tableGames.ts`'teki `passive`i silmek yeter.
   */
  readonly passive?: true;
  /** Masadaki kişi sayısı: en az ve en çok. */
  readonly players: readonly [min: number, max: number];
  /** Şans oyunu: oyuncunun gerçek seçimi yok, seviye seçimi gösterilmez. */
  readonly chance?: true;
}

/** Bölüm içindeki sıra: en çok oynanan üstte. */
export const GAMES: readonly GameInfo[] = [
  { id: "batak", section: "cards", ready: true, players: [4, 4] },
  { id: "ucluBatak", section: "cards", ready: true, players: [3, 3] },
  { id: "king", section: "cards", ready: true, players: [4, 4] },
  { id: "pisti", section: "cards", ready: true, players: [2, 4] },
  { id: "pisYedili", section: "cards", ready: true, players: [2, 4] },
  { id: "papazKimde", section: "cards", ready: true, players: [2, 4], chance: true },
  { id: "ucBesSekiz", section: "cards", ready: true, players: [3, 3] },
  { id: "okey", section: "tiles", ready: true, players: [4, 4] },
  { id: "yuzBir", section: "tiles", ready: true, players: [4, 4] },
  { id: "tavla", section: "board", ready: true, players: [2, 2] },
  { id: "turnuvaTavla", section: "board", ready: true, players: [2, 2] },
  // Kullanıcı kararı, 26.12.2026: çocuklar için düşünülmüştü, kelime oyunları gelince gerek kalmadı.
  { id: "kizTavlasi", section: "board", ready: false, passive: true, players: [2, 2], chance: true },
  { id: "perisan", section: "tiles", ready: true, players: [4, 4] },
  { id: "dama", section: "board", ready: true, players: [2, 2] },
  { id: "satranc", section: "board", ready: true, players: [2, 2] },
  { id: "domino", section: "tiles", ready: true, players: [2, 4] },
  { id: "kastet", section: "tiles", ready: true, players: [2, 4] },
  { id: "kelimeDizme", section: "words", ready: true, players: [2, 4] },
  { id: "kelimeYarisi", section: "words", ready: true, players: [2, 100] },
  { id: "wordRace", section: "words", ready: true, players: [2, 100] },
  // yeni-oyun: katalog
];

export function gameInfo(id: GameId): GameInfo {
  return GAMES.find((g) => g.id === id)!;
}

/** Bölümün oyunları: önce oynanabilenler, sonra "Yakında" olanlar; ikisi de katalog sırasıyla. Pasif oyunlar yok. */
export function gamesOf(section: SectionId): { ready: readonly GameInfo[]; soon: readonly GameInfo[] } {
  const games = GAMES.filter((g) => g.section === section && !g.passive);
  return { ready: games.filter((g) => g.ready), soon: games.filter((g) => !g.ready) };
}
