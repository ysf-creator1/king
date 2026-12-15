/**
 * Hesaplayıcı (SPEC §6): masada gerçek kartla oynanan oyunun puanı. Saf fonksiyonlar;
 * haklar, puanlar ve sıfır toplam motorun kurallarıyla hesaplanır (docs/KURALLAR.md).
 *
 * Oyuncular oturuş sırasıyla, oyun yönünde girilir: `i`. oyuncudan sonra `(i + 1) % 4`. seçer.
 * Bu yüzden `rules.direction` burada kullanılmaz.
 */
import {
  CLASSIC_RULES,
  CONTRACT_KINDS,
  SEATS,
  SUITS,
  TRUMPS_PER_PLAYER,
  contractOptions,
  handTotal,
  handUnits,
  isPenalty,
  penaltyCounts,
  selectionRights,
  totalHands,
  validateRules,
  type ContractKind,
  type HandRecord,
  type PerSeat,
  type Seat,
  type SelectionRights,
  type Suit,
  type TableRules,
} from "@king/engine";

export interface CalcHand {
  readonly selector: Seat;
  readonly contract: ContractKind;
  /**
   * Koz rengi. Hesaplayıcı sormaz (puanı etkilemez), yeni ellerde hep `null`.
   * M5'in ilk sürümünde girilmiş eski kayıtlarda renk olabilir.
   */
  readonly trump: Suit | null;
  /** Oyuncu başına alınan birim: el, kupa, K/J, kız, son iki el, Rıfkı ya da koz eli. */
  readonly counts: PerSeat<number>;
}

export interface CalcSession {
  readonly version: 1;
  readonly id: string;
  readonly name: string;
  readonly players: PerSeat<string>;
  readonly rules: TableRules;
  /** İlk eli seçen oyuncu. Sonraki ellerde seçen, önceki elin seçeninden sonra gelendir. */
  readonly firstSelector: Seat;
  readonly hands: readonly CalcHand[];
  /** Unix zamanı (ms). */
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface NewSessionInput {
  readonly id: string;
  readonly name: string;
  readonly players: PerSeat<string>;
  readonly rules?: TableRules;
  readonly firstSelector?: Seat;
  readonly now: number;
}

export const MAX_NAME_LENGTH = 16;
export const MAX_SESSION_NAME_LENGTH = 40;

export function createSession(input: NewSessionInput): CalcSession {
  return {
    version: 1,
    id: input.id,
    name: input.name.trim().slice(0, MAX_SESSION_NAME_LENGTH),
    players: input.players.map((p) => p.trim().slice(0, MAX_NAME_LENGTH)) as unknown as PerSeat<string>,
    rules: input.rules ?? CLASSIC_RULES,
    firstSelector: input.firstSelector ?? 0,
    hands: [],
    createdAt: input.now,
    updatedAt: input.now,
  };
}

export const nextPlayer = (seat: Seat): Seat => ((seat + 1) % 4) as Seat;

/** Elin puanları: birim × birim puan. */
export function handScores(hand: CalcHand, rules: TableRules): PerSeat<number> {
  const unit = rules.scores[hand.contract];
  return hand.counts.map((n) => n * unit) as unknown as PerSeat<number>;
}

/** Motorun hak hesaplarına giden kayıtlar. */
export function toRecords(hands: readonly CalcHand[], rules: TableRules): HandRecord[] {
  return hands.map((h, handIndex) => ({
    handIndex,
    selector: h.selector,
    contract: h.contract,
    trump: h.trump,
    scores: handScores(h, rules),
    tricksPlayed: 13,
  }));
}

export function totals(session: CalcSession): PerSeat<number> {
  const sums = [0, 0, 0, 0];
  for (const h of session.hands) handScores(h, session.rules).forEach((v, i) => (sums[i]! += v));
  return sums as unknown as PerSeat<number>;
}

/** Yeni elin varsayılan seçeni. */
export function nextSelector(session: CalcSession): Seat {
  const last = session.hands.at(-1);
  return last === undefined ? session.firstSelector : nextPlayer(last.selector);
}

/** "King yapma" (KURALLAR §9): koz elinde ayarlanan sayıda el alan ilk oyuncu ve o elin sırası. */
export function kingMade(session: CalcSession): { seat: Seat; handIndex: number } | null {
  const need = session.rules.kingEndsGame;
  if (need === "off") return null;
  for (const [handIndex, h] of session.hands.entries()) {
    if (h.contract !== "koz") continue;
    const seat = SEATS.find((s) => h.counts[s] >= need);
    if (seat !== undefined) return { seat, handIndex };
  }
  return null;
}

export function handLimit(session: CalcSession): number {
  return totalHands(session.rules);
}

export function isFinished(session: CalcSession): boolean {
  return session.hands.length >= handLimit(session) || kingMade(session) !== null;
}

/** Kazananlar: King yapan; yoksa en yüksek puanlılar (eşitlikte hepsi). */
export function winners(session: CalcSession): Seat[] {
  const king = kingMade(session);
  if (king) return [king.seat];
  const t = totals(session);
  const best = Math.max(...t);
  return SEATS.filter((s) => t[s] === best);
}

export interface RankRow {
  readonly seat: Seat;
  readonly total: number;
  /** 1'den başlar; eşit puanlılar aynı sırayı paylaşır (1, 1, 3, 4). */
  readonly rank: number;
}

/** Sıralama. King yapan, puanı ne olursa olsun birinci sayılır. */
export function ranking(session: CalcSession): RankRow[] {
  const t = totals(session);
  const king = kingMade(session)?.seat ?? null;
  const key = (s: Seat) => (s === king ? Number.POSITIVE_INFINITY : t[s]);
  const order = [...SEATS].sort((a, b) => key(b) - key(a) || a - b);
  return order.map((seat) => ({
    seat,
    total: t[seat],
    rank: 1 + order.filter((o) => key(o) > key(seat)).length,
  }));
}

export interface ZeroSumCheck {
  readonly total: number;
  /** Oynanan ellerin toplamı: varsayılan puanlarla tam partide 0 (KURALLAR §2). */
  readonly expected: number;
  readonly ok: boolean;
}

export function zeroSumCheck(session: CalcSession): ZeroSumCheck {
  const total = totals(session).reduce((a, b) => a + b, 0);
  const expected = session.hands.reduce((sum, h) => sum + handTotal(h.contract, session.rules), 0);
  return { total, expected, ok: total === expected };
}

// ——— El girişi ———

export interface EntryCheck {
  readonly sum: number;
  readonly need: number;
  readonly ok: boolean;
}

export function checkCounts(contract: ContractKind, counts: PerSeat<number>): EntryCheck {
  const need = handUnits(contract);
  const sum = counts.reduce((a, b) => a + b, 0);
  return { sum, need, ok: sum === need && counts.every((n) => Number.isInteger(n) && n >= 0 && n <= need) };
}

export type ChipBlock = "used" | "noPenaltyLeft" | "noTrumpLeft" | "penaltyOnly";

export interface ContractChip {
  readonly kind: ContractKind;
  /** Bu kontrat partide kaç kez oynandı (düzenlenen el hariç). */
  readonly used: number;
  readonly limit: number;
  readonly enabled: boolean;
  /** Seçilemiyorsa nedeni. `used`: sınır doldu (üstü çizili). */
  readonly blocked: ChipBlock | null;
}

/** Bir el dışarıda bırakılarak (düzenlenen el) kalan eller. */
function othersThan(hands: readonly CalcHand[], skip: number | null): CalcHand[] {
  return skip === null ? [...hands] : hands.filter((_, i) => i !== skip);
}

/**
 * `handIndex`. elde `selector` için kontrat çipleri. `editIndex` verilirse o el sayılmaz
 * (düzenlenirken kendi hakkını geri alır).
 */
export function contractChips(session: CalcSession, handIndex: number, selector: Seat, editIndex: number | null = null): ContractChip[] {
  const rules = session.rules;
  const others = toRecords(othersThan(session.hands, editIndex), rules);
  const options = new Set(contractOptions(rules, others, handIndex, selector));
  if (rules.selectionMode === "naturel") {
    const fixed = rules.naturelOrder[handIndex];
    if (fixed === undefined) return [];
    return [{ kind: fixed, used: 0, limit: 0, enabled: true, blocked: null }];
  }
  const counts = penaltyCounts(others);
  const kozUsed = others.filter((h) => h.contract === "koz").length;
  const rights = selectionRights(others, selector);
  return CONTRACT_KINDS.map((kind) => {
    const used = isPenalty(kind) ? counts[kind] : kozUsed;
    const limit = isPenalty(kind) ? rules.maxPerPenalty : 4 * TRUMPS_PER_PLAYER;
    let blocked: ChipBlock | null = null;
    if (!options.has(kind)) {
      if (used >= limit) blocked = "used";
      else if (isPenalty(kind)) blocked = rights.penaltiesLeft <= 0 ? "noPenaltyLeft" : "used";
      else if (rights.trumpsLeft <= 0) blocked = "noTrumpLeft";
      else blocked = "penaltyOnly";
    }
    return { kind, used, limit, enabled: blocked === null, blocked };
  });
}

/** Oyuncunun kalan seçim hakları (yalnız `secmeli`). */
export function rightsOf(session: CalcSession, seat: Seat): SelectionRights {
  return selectionRights(toRecords(session.hands, session.rules), seat);
}

export interface Draft {
  /** Düzenlenen elin sırası; yeni el için `null`. */
  readonly editIndex: number | null;
  readonly selector: Seat;
  readonly contract: ContractKind | null;
  readonly trump: Suit | null;
  readonly counts: PerSeat<number>;
}

const ZERO: PerSeat<number> = [0, 0, 0, 0];

/** Sıradaki el için boş giriş. Naturel düzende kontrat sabittir. */
export function newDraft(session: CalcSession): Draft {
  const index = session.hands.length;
  const fixed = session.rules.selectionMode === "naturel" ? (session.rules.naturelOrder[index] ?? null) : null;
  return { editIndex: null, selector: nextSelector(session), contract: fixed, trump: null, counts: ZERO };
}

export function draftFor(session: CalcSession, editIndex: number): Draft {
  const h = session.hands[editIndex];
  if (h === undefined) return newDraft(session);
  return { editIndex, selector: h.selector, contract: h.contract, trump: h.trump, counts: h.counts };
}

export function draftIndex(session: CalcSession, draft: Draft): number {
  return draft.editIndex ?? session.hands.length;
}

export type DraftProblem = "finished" | "noContract" | "notAllowed" | "counts";

/** Girişin kaydedilmesine engel olan ilk sorun; yoksa `null`. */
export function draftProblem(session: CalcSession, draft: Draft): DraftProblem | null {
  if (draft.editIndex === null && isFinished(session)) return "finished";
  if (draft.contract === null) return "noContract";
  const chip = contractChips(session, draftIndex(session, draft), draft.selector, draft.editIndex).find(
    (c) => c.kind === draft.contract,
  );
  if (!chip?.enabled) return "notAllowed";
  if (!checkCounts(draft.contract, draft.counts).ok) return "counts";
  return null;
}

/** Girişi kaydeder (yeni el ya da düzenleme). Geçersizse oturum aynen döner. */
export function commitDraft(session: CalcSession, draft: Draft, now: number): CalcSession {
  if (draftProblem(session, draft) !== null || draft.contract === null) return session;
  const hand: CalcHand = {
    selector: draft.selector,
    contract: draft.contract,
    trump: draft.contract === "koz" ? draft.trump : null,
    counts: draft.counts,
  };
  const hands = [...session.hands];
  if (draft.editIndex === null) hands.push(hand);
  else hands[draft.editIndex] = hand;
  return { ...session, hands, updatedAt: now };
}

/**
 * Eli siler. Naturel düzende kontrat sırası elin sırasına bağlı olduğundan yalnız son el silinir.
 */
export function canDeleteHand(session: CalcSession, index: number): boolean {
  if (index < 0 || index >= session.hands.length) return false;
  return session.rules.selectionMode !== "naturel" || index === session.hands.length - 1;
}

export function deleteHand(session: CalcSession, index: number, now: number): CalcSession {
  if (!canDeleteHand(session, index)) return session;
  return { ...session, hands: session.hands.filter((_, i) => i !== index), updatedAt: now };
}

/** Oyuncunun sayısı en fazla kaç olabilir: kontratın toplamından diğerlerinin girdiği düşülür. */
export function maxCount(draft: Draft, seat: Seat): number {
  if (draft.contract === null) return 0;
  const others = draft.counts.reduce((a, b) => a + b, 0) - draft.counts[seat];
  return Math.max(0, handUnits(draft.contract) - others);
}

/** Birim sayısını değiştirir; toplam kontratın birimini aşamaz (fazla giriş yapılamaz). */
export function bumpCount(draft: Draft, seat: Seat, delta: number): Draft {
  const max = maxCount(draft, seat);
  const counts = draft.counts.map((n, i) => (i === seat ? Math.min(Math.max(n, max), Math.max(0, n + delta)) : n));
  return { ...draft, counts: counts as unknown as PerSeat<number> };
}

/** Kontrat değişince sayılar sıfırlanır (birimin anlamı değişir). */
export function pickContract(draft: Draft, contract: ContractKind): Draft {
  if (draft.contract === contract) return draft;
  return { ...draft, contract, trump: contract === "koz" ? draft.trump : null, counts: ZERO };
}

// ——— Yedek (JSON) ———

export const EXPORT_KIND = "king.calc-history";

export interface CalcExport {
  readonly kind: typeof EXPORT_KIND;
  readonly version: 1;
  readonly exportedAt: number;
  readonly sessions: readonly CalcSession[];
}

export function exportSessions(sessions: readonly CalcSession[], now: number): CalcExport {
  return { kind: EXPORT_KIND, version: 1, exportedAt: now, sessions };
}

const isSeat = (v: unknown): v is Seat => v === 0 || v === 1 || v === 2 || v === 3;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Kayıttan ya da içe aktarılan dosyadan gelen oturumu denetler; bozuksa `null`. */
export function parseSession(raw: unknown): CalcSession | null {
  if (!isRecord(raw) || raw.version !== 1) return null;
  const { id, name, players, rules, firstSelector, hands, createdAt, updatedAt } = raw;
  if (typeof id !== "string" || id === "" || typeof name !== "string") return null;
  if (!Array.isArray(players) || players.length !== 4 || !players.every((p) => typeof p === "string")) return null;
  if (!isRecord(rules) || validateRules(rules as unknown as TableRules).length > 0) return null;
  if (!isSeat(firstSelector) || !Array.isArray(hands)) return null;
  if (typeof createdAt !== "number" || typeof updatedAt !== "number") return null;
  const parsed: CalcHand[] = [];
  for (const h of hands as unknown[]) {
    if (!isRecord(h) || !isSeat(h.selector) || !CONTRACT_KINDS.includes(h.contract as ContractKind)) return null;
    const contract = h.contract as ContractKind;
    const trump = contract === "koz" && SUITS.includes(h.trump as Suit) ? (h.trump as Suit) : null;
    if (!Array.isArray(h.counts) || h.counts.length !== 4) return null;
    const counts = h.counts as unknown as PerSeat<number>;
    if (!checkCounts(contract, counts).ok) return null;
    parsed.push({ selector: h.selector, contract, trump, counts });
  }
  return {
    version: 1,
    id,
    name,
    players: players as unknown as PerSeat<string>,
    rules: rules as unknown as TableRules,
    firstSelector,
    hands: parsed,
    createdAt,
    updatedAt,
  };
}

/** İçe aktarılan JSON metni. Geçersizse `null`; bozuk oturumlar atlanır. */
export function parseExport(text: string): { sessions: CalcSession[]; skipped: number } | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(raw) || raw.kind !== EXPORT_KIND || !Array.isArray(raw.sessions)) return null;
  const sessions: CalcSession[] = [];
  let skipped = 0;
  for (const s of raw.sessions as unknown[]) {
    const p = parseSession(s);
    if (p) sessions.push(p);
    else skipped++;
  }
  return { sessions, skipped };
}

/** İki listeyi birleştirir: aynı kimlikte yeni olan (updatedAt) kalır. Yeniden eskiye sıralı. */
export function mergeSessions(a: readonly CalcSession[], b: readonly CalcSession[]): CalcSession[] {
  const byId = new Map<string, CalcSession>();
  for (const s of [...a, ...b]) {
    const old = byId.get(s.id);
    if (old === undefined || s.updatedAt > old.updatedAt) byId.set(s.id, s);
  }
  return [...byId.values()].sort((x, y) => y.updatedAt - x.updatedAt);
}

// ——— Öne çıkanlar (paylaşım görseli) ———

/** Paylaşım görseli ve oyun sonu için ortak giriş: Hesaplayıcı ya da bilgisayara karşı oyun. */
export interface ScoreLine {
  readonly contract: ContractKind;
  readonly trump: Suit | null;
  readonly scores: PerSeat<number>;
}

export interface Highlight<T> {
  readonly seats: readonly Seat[];
  readonly value: T;
}

export interface Highlights {
  /** El Almaz ve koz ellerinde alınan el sayısı (yalnız bu ellerde her el tek tek sayılır). */
  readonly mostTricks: Highlight<number> | null;
  readonly rifki: Highlight<number> | null;
  readonly bestTrump: { readonly seat: Seat; readonly score: number; readonly trump: Suit | null } | null;
}

export function linesOf(session: CalcSession): ScoreLine[] {
  return session.hands.map((h) => ({ contract: h.contract, trump: h.trump, scores: handScores(h, session.rules) }));
}

function top(values: PerSeat<number>): Highlight<number> | null {
  const best = Math.max(...values);
  if (best <= 0) return null;
  return { seats: SEATS.filter((s) => values[s] === best), value: best };
}

export function highlights(lines: readonly ScoreLine[], rules: TableRules): Highlights {
  const tricks = [0, 0, 0, 0];
  const rifki = [0, 0, 0, 0];
  let bestTrump: Highlights["bestTrump"] = null;
  for (const line of lines) {
    const unit = rules.scores[line.contract];
    const counts = line.scores.map((v) => (unit === 0 ? 0 : Math.round(v / unit)));
    if (line.contract === "elAlmaz" || line.contract === "koz") counts.forEach((n, i) => (tricks[i]! += n));
    if (line.contract === "rifki") counts.forEach((n, i) => (rifki[i]! += n));
    if (line.contract === "koz") {
      for (const seat of SEATS) {
        const score = line.scores[seat];
        if (score > 0 && (bestTrump === null || score > bestTrump.score)) bestTrump = { seat, score, trump: line.trump };
      }
    }
  }
  return {
    mostTricks: top(tricks as unknown as PerSeat<number>),
    rifki: top(rifki as unknown as PerSeat<number>),
    bestTrump,
  };
}
