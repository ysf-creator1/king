/**
 * Masa ayarları (docs/KURALLAR.md §3, §5, §6, §7). Varsayılan: "Klasik King".
 * Düz JSON: profil olarak kaydedilir ve M7'de ağdan gider.
 */

export const PENALTY_KINDS = ["elAlmaz", "kupa", "erkek", "kiz", "sonIki", "rifki"] as const;
export type PenaltyKind = (typeof PENALTY_KINDS)[number];
export type ContractKind = PenaltyKind | "koz";
export const CONTRACT_KINDS: readonly ContractKind[] = [...PENALTY_KINDS, "koz"];

export function isPenalty(kind: ContractKind): kind is PenaltyKind {
  return kind !== "koz";
}

/** Birim puanlar: ceza başına (negatif) ve koz elinde alınan el başına (pozitif). */
export type ScoreTable = Readonly<Record<ContractKind, number>>;

export type Direction = "ccw" | "cw";
export type SelectionMode = "secmeli" | "naturel";
export type FirstSelector = "twoOfDiamonds" | "random" | "manual";
export type OvertakeScope = "trumpLed" | "anyTrump";
export type KingEndsGame = "off" | 10 | 11 | 13;

export interface TableRules {
  /** Oyun yönü. ccw: sıradaki oyuncu `(seat + 1) % 4`; cw: `(seat + 3) % 4`. */
  readonly direction: Direction;
  readonly selectionMode: SelectionMode;
  /** `naturel` düzende oynanacak kontratlar, sırayla. Parti uzunluğu bu listenin boyudur. */
  readonly naturelOrder: readonly ContractKind[];
  /** Aynı ceza türü bütün oyunda en fazla kaç kez seçilebilir (`secmeli`). En az 2. */
  readonly maxPerPenalty: number;
  readonly firstSelector: FirstSelector;
  /** İlk N elde koz seçilemez (`secmeli`). 0–12. */
  readonly firstHandsPenaltyOnly: number;
  readonly trumpMustRuff: boolean;
  readonly trumpMustOvertake: boolean;
  readonly overtakeScope: OvertakeScope;
  readonly noTrumpLeadUntilBroken: boolean;
  readonly kingEndsGame: KingEndsGame;
  readonly misdealIfWeakTrumpHand: boolean;
  readonly penaltyMustOvertake: boolean;
  readonly noHeartLeadUntilBroken: boolean;
  readonly mustDiscardPenaltyWhenVoid: boolean;
  readonly mustDropPenaltyWhenBeaten: boolean;
  readonly endWhenPenaltiesGone: boolean;
  readonly scores: ScoreTable;
}

/** `secmeli` düzende her oyuncunun hakları: 3 ceza + 2 koz. */
export const PENALTIES_PER_PLAYER = 3;
export const TRUMPS_PER_PLAYER = 2;
export const SECMELI_HANDS = 4 * (PENALTIES_PER_PLAYER + TRUMPS_PER_PLAYER);

export const DEFAULT_SCORES: ScoreTable = {
  elAlmaz: -50,
  kupa: -30,
  erkek: -60,
  kiz: -100,
  sonIki: -180,
  rifki: -320,
  koz: 50,
};

/** Naturel varsayılan sırası: 6 ceza, aynısı bir kez daha, ardından 8 koz eli. */
export const DEFAULT_NATUREL_ORDER: readonly ContractKind[] = [
  ...PENALTY_KINDS,
  ...PENALTY_KINDS,
  ...Array<ContractKind>(8).fill("koz"),
];

export const CLASSIC_RULES: TableRules = {
  direction: "ccw",
  selectionMode: "secmeli",
  naturelOrder: DEFAULT_NATUREL_ORDER,
  maxPerPenalty: 2,
  firstSelector: "twoOfDiamonds",
  firstHandsPenaltyOnly: 4,
  trumpMustRuff: true,
  trumpMustOvertake: true,
  overtakeScope: "trumpLed",
  noTrumpLeadUntilBroken: true,
  kingEndsGame: "off",
  misdealIfWeakTrumpHand: true,
  penaltyMustOvertake: false,
  noHeartLeadUntilBroken: true,
  mustDiscardPenaltyWhenVoid: true,
  mustDropPenaltyWhenBeaten: true,
  endWhenPenaltiesGone: true,
  scores: DEFAULT_SCORES,
};

/** Partideki el sayısı. */
export function totalHands(rules: TableRules): number {
  return rules.selectionMode === "naturel" ? rules.naturelOrder.length : SECMELI_HANDS;
}

const oneOf = <T>(value: unknown, options: readonly T[]): boolean => options.includes(value as T);
const isInt = (v: unknown, min: number, max: number): boolean =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

/**
 * Ayarları denetler. Sorun yoksa boş dizi; varsa sorunlu alanların adları.
 * Kayıtlı profiller ve (M7'de) ağdan gelen ayarlar için.
 */
export function validateRules(rules: TableRules): string[] {
  const r = rules as unknown as Record<string, unknown>;
  const problems: string[] = [];
  const check = (field: string, ok: boolean) => {
    if (!ok) problems.push(field);
  };
  check("direction", oneOf(r.direction, ["ccw", "cw"]));
  check("selectionMode", oneOf(r.selectionMode, ["secmeli", "naturel"]));
  check(
    "naturelOrder",
    Array.isArray(r.naturelOrder) &&
      r.naturelOrder.length >= 1 &&
      r.naturelOrder.length <= 40 &&
      r.naturelOrder.every((k) => oneOf(k, CONTRACT_KINDS)),
  );
  // En az 2: 6 tür × 2 = 12 ceza hakkı; daha azında seçim tıkanır.
  check("maxPerPenalty", isInt(r.maxPerPenalty, 2, 12));
  check("firstSelector", oneOf(r.firstSelector, ["twoOfDiamonds", "random", "manual"]));
  // En fazla 12: herkes ilk 12 elde 3 kez seçer ve 3 ceza hakkı vardır.
  check("firstHandsPenaltyOnly", isInt(r.firstHandsPenaltyOnly, 0, 12));
  for (const flag of [
    "trumpMustRuff",
    "trumpMustOvertake",
    "noTrumpLeadUntilBroken",
    "misdealIfWeakTrumpHand",
    "penaltyMustOvertake",
    "noHeartLeadUntilBroken",
    "mustDiscardPenaltyWhenVoid",
    "mustDropPenaltyWhenBeaten",
    "endWhenPenaltiesGone",
  ]) {
    check(flag, typeof r[flag] === "boolean");
  }
  check("overtakeScope", oneOf(r.overtakeScope, ["trumpLed", "anyTrump"]));
  check("kingEndsGame", oneOf(r.kingEndsGame, ["off", 10, 11, 13]));
  const scores = r.scores as Record<string, unknown> | undefined;
  check(
    "scores",
    typeof scores === "object" &&
      scores !== null &&
      CONTRACT_KINDS.every((k) => typeof scores[k] === "number" && Number.isFinite(scores[k])),
  );
  return problems;
}
