/**
 * Tavla: görüş, hamleler ve konum hesabı. Bütün bilgi açıktır (yalnız zarın gelecekteki değeri gizli).
 *
 * Konum oyuncuya göre tutulur: `me[i]` benim `i` numaralı hanemdeki pul sayısı (1–24; 1–6 evim),
 * `me[25]` kırık (barda) pullarım, `me[0]` topladıklarım. Rakibin `j` hanesi benim `25 - j` hanemdir.
 */
import { isIndex, isRecord, type BaseView, type RuleField } from "../core.js";

export interface TavlaRules {
  /** Maç bu kadar sayıya kadar oynanır. */
  readonly matchTo: number;
  /** Rakip hiç pul toplamadan biten oyun mars: 2 sayı. */
  readonly mars: boolean;
  /** Vur-kaç serbest: kendi evinde kıran pul aynı turda kendi pulunun üstüne (kapıya) kaçabilir. */
  readonly hitRun: boolean;
}

export const TAVLA_FIELDS: readonly RuleField<TavlaRules>[] = [
  { key: "matchTo", kind: "choice", options: [1, 3, 5, 7], fallback: 5 },
  { key: "mars", kind: "toggle", fallback: true },
  { key: "hitRun", kind: "toggle", fallback: false },
];

/** Vur-kaç yapılabilir mi. Turnuva tavlasında (uluslararası kural) hep serbest; ayar öncesi kayıtlı oyun da öyle sürer. */
export const mayHitRun = (rules: object): boolean => (rules as Partial<TavlaRules>).hitRun !== false;

/** Turnuva tavlası: katlama küpü, Crawford, üçlü mars. */
export interface TurnuvaRules {
  readonly matchTo: number;
  /** Maça bir sayı kalan ilk oyunda küp kullanılmaz. */
  readonly crawford: boolean;
  /** Rakip pul toplamadan, pulu kırıkta ya da senin evindeyken biterse 3 sayı. */
  readonly backgammon: boolean;
}

export const TURNUVA_FIELDS: readonly RuleField<TurnuvaRules>[] = [
  { key: "matchTo", kind: "choice", options: [3, 5, 7, 11], fallback: 5 },
  { key: "crawford", kind: "toggle", fallback: true },
  { key: "backgammon", kind: "toggle", fallback: true },
];

/** Katlama küpü: değeri, sahibi (null: ortada), bekleyen teklif. */
export interface Cube {
  readonly value: number;
  readonly owner: number | null;
  /** Katlayan oyuncu; karşısı kabul ya da pes eder. */
  readonly offer: number | null;
  /** Bu oyun Crawford oyunu: küp kullanılmaz. */
  readonly crawford: boolean;
}

/** Kaybedenin artık yetişemeyeceği oyun: ona "bitirelim mi" diye sorulur, cevap gelene dek oyun bekler. */
export interface Ending {
  /** Kaybeden (sorulan) oyuncu. */
  readonly seat: number;
  /** Kesinleşen sonuç; `points` kazananın alacağı sayı (küple). */
  readonly kind: "won" | "mars" | "backgammon";
  readonly points: number;
  /** null: cevap bekleniyor. Bir oyunda bir kez sorulur. */
  readonly answer: "concede" | "playOn" | null;
}

/** Oyunun sonlarında pes etme: oyuncu kendisi bırakır ya da karşısına teklif eder (docs/kurallar/tavla.md → Pes etme). */
export interface Resign {
  /** Pes eden ya da pes etmesi istenen oyuncu. */
  readonly seat: number;
  /** Teklif eden; kendisi pes ettiyse `seat` ile aynı. */
  readonly by: number;
  readonly kind: Ending["kind"];
  /** Karşısının alacağı sayı (küple). */
  readonly points: number;
  /** null: cevap bekleniyor. "no" teklif edenin turu bitene dek durur: bir turda bir kez sorulur. */
  readonly answer: "yes" | "no" | null;
}

export const BAR = 25;
export const OFF = 0;
export const CHECKERS = 15;

/** Bir pul hareketi: `from` hanesinden (ya da kırıktan, 25) `die` kadar. Hep oynayana göre. */
export interface Step {
  readonly from: number;
  readonly die: number;
}

export type TavlaMove =
  | { readonly type: "roll" }
  | { readonly type: "play"; readonly steps: readonly Step[] }
  /** Turnuva tavlası: zar atmadan önce katla; karşı taraf kabul eder ya da pes eder. */
  | { readonly type: "double" }
  | { readonly type: "take" }
  | { readonly type: "drop" }
  /** Sonuç kesinleşince kaybeden: oyunu bitir ya da sonuna kadar oyna. */
  | { readonly type: "concede" }
  | { readonly type: "playOn" }
  /** Oyunun sonlarında, zar atmadan önce: pes et ya da karşıya pes etmesini teklif et; karşısı kabul ya da reddeder. */
  | { readonly type: "resign" }
  | { readonly type: "askResign" }
  | { readonly type: "resignYes" }
  | { readonly type: "resignNo" };

const PLAIN_MOVES = ["roll", "double", "take", "drop", "concede", "playOn", "resign", "askResign", "resignYes", "resignNo"] as const;

export interface Side {
  readonly me: readonly number[];
  readonly op: readonly number[];
  /** Vur-kaç yasakken: bu turda kendi evimde pul kıran pullarımın durduğu haneler. Yalnız tur içinde. */
  readonly stay?: readonly number[];
}

export interface TavlaView<R extends { readonly matchTo: number } = TavlaRules> extends BaseView<R> {
  readonly step: "roll" | "move";
  /** Atılan zarlar (çiftte iki aynı sayı); atılmadıysa boş. */
  readonly dice: readonly number[];
  /** Her oyuncu için kendi gözünden konum: `sides[koltuk]`. */
  readonly sides: readonly Side[];
  /** Oyunun ilk zarı: kim başladı (ikisi birer zar attı). */
  readonly opening: readonly number[] | null;
  /** Yalnız turnuva tavlasında. */
  readonly cube: Cube | null;
  /** Sonuç kesinleştiyse; değilse null. */
  readonly ending: Ending | null;
  /** Son pes etme ya da pes teklifi; yoksa null. */
  readonly resign: Resign | null;
}

export type TurnuvaView = TavlaView<TurnuvaRules>;

/** Küpü şimdi katlayabilir miyim (zar atmadan önce). */
export function canDouble(view: TavlaView<{ readonly matchTo: number }>): boolean {
  const { cube } = view;
  return cube !== null && view.ending?.answer !== null && view.resign?.answer !== null && view.phase === "play" && view.turn === view.me && view.step === "roll" && cube.offer === null && !cube.crawford && (cube.owner === null || cube.owner === view.me) && view.scores[view.me]! < view.rules.matchTo;
}

/** Başlangıç dizilişi: 24'te 2, 13'te 5, 8'de 3, 6'da 5. */
export function startSide(): number[] {
  const side = Array.from({ length: 26 }, () => 0);
  side[24] = 2;
  side[13] = 5;
  side[8] = 3;
  side[6] = 5;
  return side;
}

/** Zarların oynanacak değerleri: çift gelirse dört kez. */
export const diceValues = (dice: readonly number[]): number[] => (dice.length === 2 && dice[0] === dice[1] ? [dice[0]!, dice[0]!, dice[0]!, dice[0]!] : [...dice]);

const allHome = (me: readonly number[]) => {
  for (let i = 7; i <= BAR; i++) if (me[i]! > 0) return false;
  return true;
};

/**
 * Bu adım vur-kaç mı: kendi evimde pul kıran pulum, aynı turda kendi pulumun üstüne gidip korunuyor. Açıkta tek
 * kalacağı yere gitmesi, bir pul daha kırması ve toplanması vur-kaç değildir (kullanıcı kararı, 1.1.2027).
 */
export const isHitRun = (side: Side, { from, die }: Step): boolean => side.me[from] === 1 && from - die > 0 && side.me[from - die]! > 0 && (side.stay?.includes(from) ?? false);

/** Kırık pulum var ve rakibin evindeki altı hane de kapı: hangi zar gelirse gelsin giremem. */
export const closedOut = ({ me, op }: Side): boolean => me[BAR]! > 0 && [1, 2, 3, 4, 5, 6].every((point) => op[point]! >= 2);

/** Tek adım yapılabilir mi; yapılabiliyorsa yeni konum. */
export function applyStep(side: Side, { from, die }: Step, hitRun = true): Side | null {
  const { me, op } = side;
  if (me[from]! <= 0 || isHitRun(side, { from, die })) return null;
  if (me[BAR]! > 0 && from !== BAR) return null;
  const to = from - die;
  // Kıran pul haneden ayrılıyorsa işareti de onunla gider.
  const hitter = me[from] === 1 && (side.stay?.includes(from) ?? false);
  const stay = hitter ? side.stay!.filter((point) => point !== from) : side.stay;
  const next: { me: number[]; op: number[]; stay?: readonly number[] } = { me: [...me], op: [...op], ...(stay ? { stay } : {}) };
  next.me[from]!--;
  if (to <= 0) {
    if (!allHome(me)) return null;
    if (to < 0) for (let i = from + 1; i <= 6; i++) if (me[i]! > 0) return null;
    next.me[OFF]!++;
    return next;
  }
  const opposite = 25 - to;
  if (op[opposite]! >= 2) return null;
  if (op[opposite] === 1) {
    next.op[opposite] = 0;
    next.op[BAR]!++;
  }
  if (hitter || (op[opposite] === 1 && !hitRun && to <= 6)) next.stay = [...(stay ?? []), to];
  next.me[to]!++;
  return next;
}

export const sideKey = (side: Side): string => `${side.me.join(",")}|${side.op.join(",")}`;

export interface Turn {
  readonly steps: readonly Step[];
  readonly result: Side;
}

/**
 * Bu zarlarla oynanabilecek bütün sıralar. Kural: zarların olabildiğince çoğu oynanır; tek zar
 * oynanabiliyorsa ve ikisi de ayrı ayrı oynanabiliyorsa büyüğü oynanır. `hitRun` false: vur-kaç yasak.
 */
export function allTurns(side: Side, dice: readonly number[], hitRun = true): Turn[] {
  const values = diceValues(dice);
  const out: Turn[] = [];
  let best = 0;
  const walk = (at: Side, left: number[], steps: Step[]) => {
    let moved = false;
    const tried = new Set<number>();
    for (let k = 0; k < left.length; k++) {
      const die = left[k]!;
      if (tried.has(die)) continue;
      tried.add(die);
      const rest = left.filter((_, i) => i !== k);
      for (let from = BAR; from >= 1; from--) {
        const next = applyStep(at, { from, die }, hitRun);
        if (next === null) continue;
        moved = true;
        walk(next, rest, [...steps, { from, die }]);
      }
    }
    if (!moved && steps.length > 0) {
      if (steps.length > best) {
        best = steps.length;
        out.length = 0;
      }
      if (steps.length === best) out.push({ steps, result: at });
    }
  };
  walk(side, values, []);
  if (best === 1 && values.length === 2 && values[0] !== values[1]) {
    const high = Math.max(...values);
    if (out.some((t) => t.steps[0]!.die === high)) return out.filter((t) => t.steps[0]!.die === high);
  }
  return out;
}

/** Sonucu aynı olan sıralardan biri (yapay zekâ için). */
export function distinctTurns(side: Side, dice: readonly number[], hitRun = true): Turn[] {
  const seen = new Map<string, Turn>();
  for (const turn of allTurns(side, dice, hitRun)) seen.set(sideKey(turn.result), seen.get(sideKey(turn.result)) ?? turn);
  return [...seen.values()];
}

/** Şimdiye dek yapılan adımlardan sonra yapılabilecek adımlar. */
export function nextSteps(turns: readonly Turn[], done: readonly Step[]): Step[] {
  const out: Step[] = [];
  for (const turn of turns) {
    if (turn.steps.length <= done.length) continue;
    if (done.some((s, i) => s.from !== turn.steps[i]!.from || s.die !== turn.steps[i]!.die)) continue;
    const step = turn.steps[done.length]!;
    if (!out.some((s) => s.from === step.from && s.die === step.die)) out.push(step);
  }
  return out;
}

/** Aynı pulun birden çok zarla tek seferde gidebileceği yer: `to` hane ya da toplama (`OFF`). */
export interface SumRoute {
  readonly to: number;
  readonly steps: readonly Step[];
}

/**
 * Seçili pulun iki (çiftte üç, dört) zarı art arda kullanarak varabileceği yerler: ara haneler de yasal
 * olmalı (kapalı haneye uğrayan yol sayılmaz). Tek zarla varılabilen yerler ve aynı yere varan ikinci yol
 * listelenmez. Pul toplandıktan sonra yol biter.
 */
export function sumRoutes(turns: readonly Turn[], done: readonly Step[], from: number): SumRoute[] {
  const single = new Set(nextSteps(turns, done).filter((o) => o.from === from).map((o) => (o.from - o.die <= 0 ? OFF : o.from - o.die)));
  const out: SumRoute[] = [];
  const walk = (at: number, path: readonly Step[]) => {
    for (const step of nextSteps(turns, [...done, ...path])) {
      if (step.from !== at) continue;
      const land = step.from - step.die;
      const next = [...path, step];
      const to = land <= 0 ? OFF : land;
      if (next.length >= 2 && !single.has(to) && !out.some((r) => r.to === to)) out.push({ to, steps: next });
      if (land > 0) walk(land, next);
    }
  };
  walk(from, []);
  return out;
}

/** Kalan yol: toplamak için gereken zar toplamı. */
export const pips = (me: readonly number[]): number => me.reduce((sum, n, i) => sum + (i === OFF ? 0 : n * i), 0);

/** Kazanınca alınan sayı (küpsüz): rakip hiç pul toplamadıysa mars (2); turnuvada pulu kırıkta ya da evimdeyse 3. */
export function gamePoints(loser: readonly number[], rules: Partial<TavlaRules & TurnuvaRules>): number {
  if (loser[OFF]! > 0) return 1;
  if (rules.backgammon) {
    for (let i = 19; i <= BAR; i++) if (loser[i]! > 0) return 3;
    return 2;
  }
  return rules.mars === false ? 1 : 2;
}

const POINT_KINDS = { 1: "won", 2: "mars", 3: "backgammon" } as const;
/** Kaybedenin pullarına göre oyunun bitişi: tek, mars, üçlü mars. */
export const endingKind = (loser: readonly number[], rules: Partial<TavlaRules & TurnuvaRules>): Ending["kind"] => POINT_KINDS[gamePoints(loser, rules) as 1 | 2 | 3];

/** Oyunun sonları: iki oyuncudan biri pul toplamaya başladı. Pes etme bundan sonra açılır. */
export const lateGame = (sides: readonly Side[]): boolean => sides[0]!.me[OFF]! > 0 || sides[0]!.op[OFF]! > 0;

/** Şimdi pes edebilir miyim (zar atmadan önce). */
export function canResign(view: TavlaView<{ readonly matchTo: number }>): boolean {
  return view.phase === "play" && view.turn === view.me && view.step === "roll" && view.ending?.answer !== null && view.resign?.answer !== null && (view.cube?.offer ?? null) === null && lateGame(view.sides);
}

/** Bu turda karşıma pes etmesini teklif edebilir miyim: reddettiyse sonraki turumda yine sorabilirim. */
export const canAskResign = (view: TavlaView<{ readonly matchTo: number }>): boolean => canResign(view) && view.resign === null;

/** `seat` şimdi pes ederse karşısının alacağı sayı. */
export const resignPoints = (view: TavlaView<{ readonly matchTo: number }>, seat: number): number => gamePoints(view.sides[seat]!.me, view.rules as Partial<TavlaRules & TurnuvaRules>) * (view.cube?.value ?? 1);

export function parseTavlaMove(raw: unknown): TavlaMove | null {
  if (!isRecord(raw)) return null;
  const plain = PLAIN_MOVES.find((type) => type === raw.type);
  if (plain) return { type: plain };
  if (raw.type !== "play" || !Array.isArray(raw.steps) || raw.steps.length > 4) return null;
  const steps: Step[] = [];
  for (const s of raw.steps as unknown[]) {
    if (!isRecord(s) || !isIndex(s.from, 26) || s.from === 0 || !isIndex(s.die, 7) || s.die === 0) return null;
    steps.push({ from: s.from, die: s.die });
  }
  return { type: "play", steps };
}
