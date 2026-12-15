/**
 * Kural turu ve bulmacalar (SPEC §5). İçerik JSON'da (`content/*.json`): yeni ders ya da bulmaca eklemek için
 * dosyaya bir kayıt eklemek yeter; `validateLesson` / `validatePuzzle` testte bütün içeriği motorla denetler.
 *
 * Sahne: sen güney koltuğundasın (0). Yerdeki kartlar oynanış sırasıyla verilir; koltuklar sondan geriye
 * hesaplanır (3 kart varsa sağ, karşı, sol açmış demektir). Yasal kartlar motorun `legalPlays` işlevinden gelir.
 */
import {
  ALL_CARD_IDS,
  CLASSIC_RULES,
  CONTRACT_KINDS,
  legalPlays,
  suitOf,
  type CardId,
  type ContractKind,
  type PlayContext,
  type Seat,
  type Suit,
  type TableRules,
  type TrickPlay,
} from "@king/engine";
import type { Segment } from "../coach/reasonText";

export interface Scene {
  readonly contract: ContractKind;
  /** Koz rengi (yalnız koz). */
  readonly trump?: Suit;
  /** Senin elin. */
  readonly hand: readonly CardId[];
  /** Yerdeki kartlar, atılış sırasıyla (en çok 3). */
  readonly trick?: readonly CardId[];
  readonly trumpBroken?: boolean;
  readonly heartsBroken?: boolean;
  /** Bu elde kaçıncı el (1–13); gösterim için. */
  readonly trickNumber?: number;
  /** Bu elde daha önce çıkmış kartlar (bulmacada bilgi olarak gösterilir). */
  readonly played?: readonly CardId[];
  /** Klasik'ten farklı masa ayarları. */
  readonly rules?: Partial<TableRules>;
}

export interface PlayTask {
  /** Doğru sayılan kartlar; boşsa her yasal kart doğru. */
  readonly accept?: readonly CardId[];
  readonly success: string;
  /** Yasal ama kabul edilmeyen karta gösterilecek açıklama. */
  readonly wrong?: string;
}

export interface LessonStep {
  readonly text: string;
  readonly scene?: Scene;
  readonly task?: PlayTask;
}

export interface Lesson {
  readonly id: string;
  /** Ders bir oyun türünü anlatıyorsa onun simgesi; temel ders için yok. */
  readonly contract?: ContractKind;
  readonly title: string;
  readonly summary: string;
  readonly steps: readonly LessonStep[];
}

export type Grade = "best" | "good" | "bad";
export const GRADES: readonly Grade[] = ["best", "good", "bad"];

export interface Puzzle {
  readonly id: string;
  readonly title: string;
  /** Zorluk 1–3. */
  readonly level: number;
  readonly scene: Scene;
  readonly prompt: string;
  /** Yasal kartların derecesi; listelenmeyen yasal kart "bad". */
  readonly grades: Readonly<Partial<Record<CardId, Grade>>>;
  readonly explanation: string;
  /** Belirli bir kart seçilince gösterilecek ek not. */
  readonly notes?: Readonly<Partial<Record<CardId, string>>>;
}

export const HUMAN: Seat = 0;

export function sceneRules(scene: Scene): TableRules {
  return { ...CLASSIC_RULES, ...scene.rules };
}

/** Yerdeki kartlar koltuklarıyla: son atan solundaki (3), ondan önceki karşıdaki (2)... */
export function scenePlays(scene: Scene): TrickPlay[] {
  const trick = scene.trick ?? [];
  return trick.map((card, i) => ({ seat: (4 - trick.length + i) as Seat, card }));
}

export function sceneContext(scene: Scene): PlayContext {
  return {
    contract: scene.contract,
    trump: scene.contract === "koz" ? (scene.trump ?? null) : null,
    rules: sceneRules(scene),
    trick: scenePlays(scene),
    trumpBroken: scene.trumpBroken ?? false,
    heartsBroken: scene.heartsBroken ?? false,
  };
}

/** Oynanamaz karta dokununca nedeni (`game/illegal.ts`) bulmak için sahnenin görüş karşılığı. */
export function sceneIllegalContext(scene: Scene) {
  const ctx = sceneContext(scene);
  return {
    phase: "play" as const,
    turn: HUMAN,
    seat: HUMAN,
    contract: ctx.contract,
    trump: ctx.trump,
    hand: scene.hand,
    currentTrick: { plays: ctx.trick },
  };
}

export function sceneLegal(scene: Scene): CardId[] {
  return legalPlays(scene.hand, sceneContext(scene));
}

export function gradeOf(puzzle: Puzzle, card: CardId): Grade {
  return puzzle.grades[card] ?? "bad";
}

export function bestCards(puzzle: Puzzle): CardId[] {
  return (Object.entries(puzzle.grades) as [CardId, Grade][]).filter(([, g]) => g === "best").map(([c]) => c);
}

/** Bir ders adımında oynanan kart doğru mu (yasal olduğu varsayılır). */
export function taskAccepts(task: PlayTask, card: CardId): boolean {
  return task.accept === undefined || task.accept.length === 0 || task.accept.includes(card);
}

const INLINE = /\{([SHDC])(\d{1,2})?\}/g;

/** "{S10}" → kart, "{H}" → renk simgesi; gerisi düz metin. */
export function parseInline(text: string): Segment[] {
  const out: Segment[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const suit = m[1] as Suit;
    out.push(m[2] === undefined ? { suit } : { card: `${suit}${m[2]}` as CardId });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function inlineProblems(text: string, where: string): string[] {
  const problems: string[] = [];
  for (const seg of parseInline(text)) {
    if (typeof seg !== "string" && "card" in seg && !ALL_CARD_IDS.includes(seg.card)) problems.push(`${where}: bilinmeyen kart ${seg.card}`);
  }
  return problems;
}

/** Sahne tutarlı mı: kartlar geçerli ve tekrar etmiyor, sıra sende, koz rengi doğru. */
export function validateScene(scene: Scene, where: string): string[] {
  const problems: string[] = [];
  const all = [...scene.hand, ...(scene.trick ?? []), ...(scene.played ?? [])];
  for (const c of all) if (!ALL_CARD_IDS.includes(c)) problems.push(`${where}: bilinmeyen kart ${c}`);
  if (new Set(all).size !== all.length) problems.push(`${where}: aynı kart iki kez`);
  if (!CONTRACT_KINDS.includes(scene.contract)) problems.push(`${where}: bilinmeyen kontrat`);
  if (scene.contract === "koz" && scene.trump === undefined) problems.push(`${where}: koz rengi yok`);
  if (scene.contract !== "koz" && scene.trump !== undefined) problems.push(`${where}: cezada koz rengi var`);
  if (scene.hand.length === 0 || scene.hand.length > 13) problems.push(`${where}: el 1–13 kart olmalı`);
  if ((scene.trick?.length ?? 0) > 3) problems.push(`${where}: yerde en çok 3 kart olur`);
  if (scene.trickNumber !== undefined && (scene.trickNumber < 1 || scene.trickNumber > 13)) problems.push(`${where}: el sırası 1–13`);
  if (scene.trickNumber !== undefined && scene.hand.length !== 14 - scene.trickNumber) problems.push(`${where}: el sırasıyla kart sayısı uyuşmuyor`);
  // Kırılmadan söz ediliyorsa ve elde yalnız o renk yoksa, kırılma bilgisi motor için anlamlıdır; burada yalnız tip denetimi.
  const lead = scene.trick?.[0];
  if (lead !== undefined && scene.contract === "koz" && scene.trump !== undefined && suitOf(lead) === scene.trump && !scene.trumpBroken) {
    // Kozla açılmışsa koz kırılmıştır (açan elinde yalnız koz kaldıysa bile kırılır).
    problems.push(`${where}: kozla açılan elde trumpBroken: true olmalı`);
  }
  if (lead !== undefined && (scene.contract === "kupa" || scene.contract === "rifki") && suitOf(lead) === "H" && !scene.heartsBroken) {
    problems.push(`${where}: kupayla açılan elde heartsBroken: true olmalı`);
  }
  return problems;
}

export function validateLesson(lesson: Lesson): string[] {
  const problems: string[] = [];
  if (lesson.steps.length < 3 || lesson.steps.length > 5) problems.push(`${lesson.id}: ders 3–5 adım olmalı`);
  lesson.steps.forEach((step, i) => {
    const where = `${lesson.id}#${i + 1}`;
    problems.push(...inlineProblems(step.text, where));
    if (step.task && !step.scene) problems.push(`${where}: görev var ama sahne yok`);
    if (!step.scene) return;
    problems.push(...validateScene(step.scene, where));
    if (!step.task) return;
    problems.push(...inlineProblems(step.task.success, where), ...inlineProblems(step.task.wrong ?? "", where));
    const legal = sceneLegal(step.scene);
    for (const c of step.task.accept ?? []) if (!legal.includes(c)) problems.push(`${where}: kabul edilen ${c} yasal değil (yasal: ${legal.join(" ")})`);
    const acceptsAll = (step.task.accept ?? []).length === 0 || legal.every((c) => step.task!.accept!.includes(c));
    if (!acceptsAll && !step.task.wrong) problems.push(`${where}: yanlış kart için açıklama (wrong) yok`);
  });
  return problems;
}

export function validatePuzzle(puzzle: Puzzle): string[] {
  const where = puzzle.id;
  const problems = [...validateScene(puzzle.scene, where), ...inlineProblems(puzzle.prompt, where), ...inlineProblems(puzzle.explanation, where)];
  const legal = sceneLegal(puzzle.scene);
  if (legal.length < 2) problems.push(`${where}: en az iki yasal kart olmalı (yasal: ${legal.join(" ")})`);
  for (const [card, grade] of Object.entries(puzzle.grades) as [CardId, Grade][]) {
    if (!legal.includes(card)) problems.push(`${where}: derecelenen ${card} yasal değil`);
    if (!GRADES.includes(grade)) problems.push(`${where}: bilinmeyen derece ${grade}`);
  }
  if (bestCards(puzzle).length === 0) problems.push(`${where}: en iyi kart yok`);
  for (const [card, note] of Object.entries(puzzle.notes ?? {}) as [CardId, string][]) {
    if (!legal.includes(card)) problems.push(`${where}: notu olan ${card} yasal değil`);
    problems.push(...inlineProblems(note, where));
  }
  if (puzzle.level < 1 || puzzle.level > 3) problems.push(`${where}: zorluk 1–3`);
  return problems;
}
