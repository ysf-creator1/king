/**
 * Tavla yapay zekâsı (her şey açık; zar gizli değil, gelecekteki zar bilinmez).
 * Konumu, kendi kendine oynayarak öğrenmiş küçük bir ağ değerlendirir (`ai/net.ts`): kazanma ve mars ihtimali.
 * Bu ihtimaller maç puanına göre tartılır (`ai/stakes.ts`).
 * - Ekstra zor: tam güç. En iyi birkaç hamle için rakibin 21 zarını ve her birine en iyi cevabını hesaplar.
 * - Zor: hamleden sonraki konuma bakar, değerini biraz yanlış okur (yalnız yakın hamleleri karıştırır).
 * - Orta: daha çok yanlış okur. Kolay: çok yanlış okur, büyük hata da yapar.
 * Pullar birbirini geçince (koşu, toplama) hiçbir seviye yanılmaz: acemi de toplayabildiği pulu toplar.
 */
import type { PlayLevel } from "../core.js";
import { HALF, OUTPUTS, Replies, flipInto, toBoard, type Board, type Judge } from "./ai/net.js";
import { stakesOf, type Stakes } from "./ai/stakes.js";
import { judge } from "./ai/brain.js";
import { BAR, canDouble, distinctTurns, mayHitRun, type Resign, type Side, type TavlaMove, type TavlaView, type TurnuvaView } from "./view.js";

/** Değeri okuma yanlışı (1 = tek oyunun yarısı kadar fark); bir hamle en iyisinden en çok bu kadar kötü olabilir. */
const BLUR: Readonly<Record<PlayLevel, number>> = { easy: 1.8, medium: 0.65, hard: 0.3, expert: 0 };
/** Küp kararında yanlışın payı: tek karar, hamle seçmekten kolay. Tam payla Orta eşit oyunda da katlıyordu. */
const CUBE_BLUR = 0.5;
/** Ekstra zor: en çok bu kadar hamle, en iyisinden en çok bu kadar geride olanlar derin hesaplanır. */
const DEEP = 6;
const DEEP_MARGIN = 0.2;

const out = new Float32Array(OUTPUTS);
const turned: Board = new Int8Array(HALF * 2);
const again: Board = new Int8Array(HALF * 2);
const replies = new Replies();

const ROLLS: readonly (readonly [number, number, number])[] = [1, 2, 3, 4, 5, 6].flatMap((a) => [1, 2, 3, 4, 5, 6].filter((b) => b >= a).map((b) => [a, b, a === b ? 1 : 2] as const));

/** Hamlemi bitirdim: karşı taraf zarı atıp en iyi cevabını verince bana kalan değer (21 zarın ortalaması). */
function lookahead(ai: Judge, after: Board, stakes: Stakes, hitRun: boolean): number {
  const theirs = flipInto(after, turned);
  let total = 0;
  for (const [a, b, w] of ROLLS) {
    const n = replies.generate(theirs, a, b, hitRun);
    let worst = Infinity;
    for (let k = 0; k < Math.max(1, n); k++) {
      // Oynayamazsa konum aynı kalır, sıra bana gelir.
      ai.run(flipInto(n === 0 ? theirs : replies.boards[k]!, again), hitRun, out);
      worst = Math.min(worst, stakes.mine(out));
    }
    total += worst * w;
  }
  return total / 36;
}

/** En gerideki pulun hanesi. */
const rear = (pulls: readonly number[]): number => pulls.reduce((far, n, point) => (n > 0 ? point : far), 0);
/** Pullar birbirini geçti: artık vurma yok, yalnız koşu ve toplama. */
const passed = ({ me, op }: Side): boolean => rear(me) + rear(op) < BAR;

/** Pes teklifinde botun umudu bu kadar azsa kabul eder (1 = tek oyunun yarısı): yaklaşık %2 kazanma ihtimali. */
const NO_HOPE = 0.05;

/** Pes teklifine cevap (her seviyede aynı): oynamak, teklif edilen sayıyı vermekten neredeyse hiç iyi değilse kabul. */
function answerResign(view: TavlaView<{ readonly matchTo: number }>, { by, points }: Resign): TavlaMove {
  // Teklif eden birazdan zar atacak: oyunun ona değeri, teklif ettiği sayıyla karşılaştırılır.
  const stakes = stakesOf(view, by);
  const worth = stakes.mine(chances(view.sides[by]!, mayHitRun(view.rules), stakes));
  return { type: worth >= stakes.won[points / (view.cube?.value ?? 1) - 1]! - NO_HOPE ? "resignYes" : "resignNo" };
}

export function decideTavla(view: TavlaView<{ readonly matchTo: number }>, level: PlayLevel, random: () => number): TavlaMove {
  // Yetişemeyeceği kesinse uzatmaz.
  if (view.ending?.answer === null) return { type: "concede" };
  if (view.resign?.answer === null) return answerResign(view, view.resign);
  if (view.step === "roll") return { type: "roll" };
  const hitRun = mayHitRun(view.rules);
  const turns = distinctTurns(view.sides[view.me]!, view.dice, hitRun);
  if (turns.length === 0) return { type: "play", steps: [] };
  if (turns.length === 1) return { type: "play", steps: turns[0]!.steps };
  const blur = passed(view.sides[view.me]!) ? 0 : BLUR[level];
  const ai = judge();
  const stakes = stakesOf(view, view.me);
  const ranked = turns
    .map((turn) => {
      const board = toBoard(turn.result.me, turn.result.op);
      // 15 pulu toplayan kazandı: ihtimaller karşının gözünden zaten kesin.
      ai.run(flipInto(board, turned), hitRun, out);
      return { turn, board, value: stakes.afterMove(out) + (random() - 0.5) * blur };
    })
    .sort((a, b) => b.value - a.value);
  const first = ranked[0]!;
  if (level !== "expert" || first.board[0] === 15) return { type: "play", steps: first.turn.steps };
  const close = ranked.slice(0, DEEP).filter((r) => r.value >= first.value - DEEP_MARGIN);
  if (close.length === 1) return { type: "play", steps: first.turn.steps };
  const best = close.map((r) => ({ r, value: lookahead(ai, r.board, stakes, hitRun) })).reduce((a, b) => (b.value > a.value ? b : a));
  return { type: "play", steps: best.r.turn.steps };
}

/** Zarı atacak oyuncunun ihtimalleri; 21 zarın en iyi hamlelerinin ortalaması (tek bakıştan daha doğru). */
export function chances(side: Side, hitRun: boolean, stakes: Stakes): Float32Array {
  const ai = judge();
  const board = toBoard(side.me, side.op);
  const total = new Float32Array(OUTPUTS);
  const best = new Float32Array(OUTPUTS);
  for (const [a, b, w] of ROLLS) {
    const n = replies.generate(board, a, b, hitRun);
    let top = -Infinity;
    for (let k = 0; k < Math.max(1, n); k++) {
      ai.run(flipInto(n === 0 ? board : replies.boards[k]!, turned), hitRun, out);
      const value = stakes.afterMove(out);
      if (value <= top) continue;
      top = value;
      best.set(out);
    }
    // Karşının gözünden benimkine: kazanma tersine döner, marslar yer değiştirir.
    const mine = [1 - best[0]!, best[3]!, best[4]!, best[1]!, best[2]!];
    for (let o = 0; o < OUTPUTS; o++) total[o]! += (mine[o]! * w) / 36;
  }
  return total;
}

/** Küpün sonradan doğru anda kullanılma payı (Janowski): 0 hiç işe yaramaz, 1 hep tam zamanında. */
const CUBE_LIFE = 0.68;

/** Küpün bir kararı: katlayanın gözünden katlamadan ve katlayınca (kabul edilirse) oyunun değeri; pes edilirse 1. */
export function cubeValues(view: TurnuvaView, doubler: number): { readonly keep: number; readonly doubled: number } {
  const cube = view.cube!;
  const now = stakesOf(view, doubler);
  const p = chances(view.sides[doubler]!, mayHitRun(view.rules), now);
  const win = p[0]!;
  const need = view.rules.matchTo - view.scores[doubler]!;
  const theirNeed = view.rules.matchTo - view.scores[1 - doubler]!;
  // Ortalama kazanç ve kayıp, sonra küpü elinde tutanın payı eklenir (Janowski'nin doğruları).
  const part = (stakes: Stakes, size: number) => {
    const { won, lost } = stakes;
    const gain = (win * won[0]! + p[1]! * (won[1]! - won[0]!) + p[2]! * (won[2]! - won[1]!)) / Math.max(win, 1e-6) / size;
    const loss = -((1 - win) * lost[0]! + p[3]! * (lost[1]! - lost[0]!) + p[4]! * (lost[2]! - lost[1]!)) / Math.max(1 - win, 1e-6) / size;
    return { gain, loss };
  };
  const a = part(now, 1);
  const b = part(stakesOf(view, doubler, 2), 2);
  // Katlanınca küp karşıya geçer: maçı zaten bitirecekse elinde bir değeri kalmaz.
  const theirLife = theirNeed <= cube.value * 2 ? 0 : CUBE_LIFE;
  const myLife = need <= cube.value ? 0 : CUBE_LIFE;
  const doubled = 2 * (win * (b.gain + b.loss + 0.5 * theirLife) - b.loss - 0.5 * theirLife);
  // Karşı taraf pes edecekse: katlamamak ancak mars arayıp 1'den çok kazanmak için anlamlıdır (küpsüz değer).
  const keep =
    doubled >= 1
      ? win * (a.gain + a.loss) - a.loss
      : cube.owner === null
        ? (4 / (4 - myLife)) * (win * (a.gain + a.loss + 0.5 * myLife) - a.loss - 0.25 * myLife)
        : win * (a.gain + a.loss + 0.5 * myLife) - a.loss;
  return { keep, doubled };
}

/**
 * Turnuva tavlası: küp kararları ve sonra Tavla gibi oynama.
 * - Ekstra zor: katlayınca kazancı artıyorsa katlar; oynayıp mars aramak daha iyiyse katlamaz; kabul etmek pes etmekten iyiyse kabul eder.
 * - Zor ve Orta: aynı hesap, seviyesine göre yanlış okuyarak (sınırdaki kararları karıştırır).
 * - Kolay: şansı %60'ı geçince katlar (erken), her teklifi kabul eder: yeni oyuncu kabul/pes adımını görsün.
 * Maç puanı (bütün seviyeler): küp zaten maçı bitirecek kadar büyükse katlamaz; rakip maça bir sayı kalmışken
 * (Crawford sonrası) geride olan ilk fırsatta katlar, çünkü kaybedecek bir şeyi yoktur.
 */
export function decideTurnuva(view: TurnuvaView, level: PlayLevel, random: () => number): TavlaMove {
  const cube = view.cube;
  const blur = level === "easy" ? 0 : (random() - 0.5) * BLUR[level] * CUBE_BLUR;
  if (cube?.offer != null && cube.offer !== view.me) {
    if (level === "easy") return { type: "take" };
    // Pes edince maç biterse son şansı kullan.
    if (view.scores[cube.offer]! + cube.value >= view.rules.matchTo) return { type: "take" };
    return { type: cubeValues(view, cube.offer).doubled + blur <= 1 ? "take" : "drop" };
  }
  if (canDouble(view)) {
    const need = view.rules.matchTo - view.scores[view.me]!;
    const theirNeed = view.rules.matchTo - view.scores[1 - view.me]!;
    if (need <= cube!.value) return decideTavla(view, level, random);
    if (theirNeed === 1 && level !== "easy") return { type: "double" };
    if (level === "easy") {
      if (chances(view.sides[view.me]!, true, stakesOf(view, view.me))[0]! > 0.6) return { type: "double" };
    } else {
      const { keep, doubled } = cubeValues(view, view.me);
      if (Math.min(1, doubled) + blur > keep) return { type: "double" };
    }
  }
  return decideTavla(view, level, random);
}
