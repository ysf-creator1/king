/**
 * Tavla yapay zekâsı (her şey açık; zar gizli değil, gelecekteki zar bilinmez).
 * - Kolay: çoğu zaman rastgele, bazen Orta gibi oynar.
 * - Orta: oynanabilecek her sıranın sonucunu değerlendirir (yol farkı, açık pul riski, kapılar, kırık pullar).
 * - Zor: en iyi birkaç sıra için rakibin 21 zar ihtimalini ve en iyi cevabını hesaba katar.
 */
import { pickRandom, type Level } from "../core.js";
import { BAR, OFF, canDouble, distinctTurns, mayHitRun, pips, type Side, type TavlaMove, type TavlaView, type TurnuvaView } from "./view.js";

/** Bir pulu `d` uzaklıktan vurma ihtimali (tek zar ya da toplam), 36'da. */
const SHOTS = [0, 11, 12, 14, 15, 15, 17, 6, 6, 5, 3, 2, 3, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 0, 1];

const flip = (side: Side): Side => ({ me: side.op, op: side.me });

/** Rakip pullarının benim hane numaramla yerleri (kırıktakiler 0: henüz girmedi, her şeyin gerisinde). */
function opponentSpots(op: readonly number[]): number[] {
  const spots: number[] = [];
  for (let j = 1; j <= BAR; j++) if (op[j]! > 0) spots.push(j === BAR ? 0 : 25 - j);
  return spots;
}

function rearmost(me: readonly number[]): number {
  for (let i = BAR; i >= 1; i--) if (me[i]! > 0) return i;
  return 0;
}

/** Kapılar, ev ve dizi (prime) değeri. */
function structure(me: readonly number[]): number {
  let value = 0;
  let run = 0;
  for (let i = 1; i <= 24; i++) {
    if (me[i]! >= 2) {
      value += i <= 6 ? 3 + i * 0.4 : i === 7 ? 4 : i <= 11 ? 2 : 0.8;
      run++;
      if (run >= 3) value += run * 1.1;
    } else run = 0;
  }
  return value;
}

/** Açık pullarımın vurulma riski ve bedeli. */
function exposure(me: readonly number[], op: readonly number[]): number {
  const spots = opponentSpots(op);
  let risk = 0;
  for (let i = 1; i <= 24; i++) {
    if (me[i] !== 1) continue;
    let shots = 0;
    for (const k of spots) {
      const d = i - k;
      if (d >= 1 && d <= 24) shots += SHOTS[d]!;
    }
    risk += (Math.min(36, shots) / 36) * (i + 8);
  }
  return risk;
}

const homePoints = (me: readonly number[]) => [1, 2, 3, 4, 5, 6].filter((i) => me[i]! >= 2).length;

/** Konumun değeri, sırası gelmeyen (hamlesini bitiren) oyuncu için. Büyük daha iyi. */
export function evaluate(side: Side): number {
  const { me, op } = side;
  if (me[OFF] === 15) return 1000;
  const pipDiff = pips(op) - pips(me);
  const contact = opponentSpots(op).some((k) => k < rearmost(me));
  if (!contact) return pipDiff * 1.2 + me[OFF]! * 2 - wastage(me);
  return (
    pipDiff +
    structure(me) -
    structure(op) * 0.8 -
    exposure(me, op) +
    exposure(op, me) * 0.25 +
    op[BAR]! * (3 + homePoints(me) * 2) -
    me[BAR]! * (3 + homePoints(op) * 2) +
    me[OFF]! * 0.6
  );
}

/** Toplarken boşa giden zar: evde üst üste yığılma ve boş alt haneler. */
function wastage(me: readonly number[]): number {
  let w = 0;
  for (let i = 1; i <= 6; i++) w += Math.max(0, me[i]! - 3) * 0.6;
  return w;
}

const ROLLS: [number, number, number][] = [];
for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) ROLLS.push([a, b, a === b ? 1 : 2]);

/** Rakip zar atıp en iyi cevabını verince bana kalan değer (ortalama). */
function lookahead(after: Side, hitRun: boolean): number {
  const theirs = flip(after);
  let total = 0;
  for (const [a, b, w] of ROLLS) {
    const replies = distinctTurns(theirs, [a, b], hitRun);
    // Oynayamazsa konum aynı kalır: sıra yine bende, değeri benim gözümden.
    const best = replies.length === 0 ? evaluate(after) : -Math.max(...replies.map((t) => evaluate(t.result)));
    total += best * w;
  }
  return total / 36;
}

export function decideTavla(view: TavlaView, level: Level, random: () => number): TavlaMove {
  // Yetişemeyeceği kesinse uzatmaz.
  if (view.ending?.answer === null) return { type: "concede" };
  if (view.step === "roll") return { type: "roll" };
  const side = view.sides[view.me]!;
  const hitRun = mayHitRun(view.rules);
  const turns = distinctTurns(side, view.dice, hitRun);
  if (turns.length === 0) return { type: "play", steps: [] };
  if (level === "easy" && random() < 0.35) return { type: "play", steps: pickRandom(turns, random).steps };
  const ranked = turns.map((t) => ({ t, v: evaluate(t.result) + (level === "easy" ? random() * 20 : random() * 0.01) })).sort((a, b) => b.v - a.v);
  if (level !== "hard") return { type: "play", steps: ranked[0]!.t.steps };
  const best = ranked.slice(0, 6).map(({ t }) => ({ t, v: lookahead(t.result, hitRun) })).reduce((a, b) => (b.v > a.v ? b : a));
  return { type: "play", steps: best.t.steps };
}

/** Sırası gelen (zar atacak) oyuncunun kazanma şansı, kaba tahmin: 21 zarın en iyi sonuçlarının ortalaması. */
export function winChance(side: Side): number {
  let total = 0;
  for (const [a, b, w] of ROLLS) {
    const turns = distinctTurns(side, [a, b]);
    total += (turns.length === 0 ? -evaluate(flip(side)) : Math.max(...turns.map((t) => evaluate(t.result)))) * w;
  }
  const value = total / 36;
  return calibrate(1 / (1 + Math.exp(-value / 10)));
}

/**
 * Ham tahmin → gerçekleşen kazanma oranı (Orta seviyeye karşı 600 oyunluk ölçüm, 18.12.2026).
 * Değerlendirme iyi konumları abartıyor (en iyi hamlenin ortalaması yukarı kayar).
 */
const CALIBRATION: readonly (readonly [number, number])[] = [
  [0, 0.03],
  [0.15, 0.2],
  [0.25, 0.26],
  [0.35, 0.37],
  [0.5, 0.43],
  [0.75, 0.49],
  [0.85, 0.59],
  [0.925, 0.68],
  [0.965, 0.83],
  [0.99, 0.91],
  [1, 0.96],
];

function calibrate(raw: number): number {
  for (let i = 1; i < CALIBRATION.length; i++) {
    const [x1, y1] = CALIBRATION[i]!;
    if (raw <= x1) {
      const [x0, y0] = CALIBRATION[i - 1]!;
      return y0 + ((raw - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return CALIBRATION.at(-1)![1];
}

/**
 * Turnuva tavlası: küp kararları ve sonra Tavla gibi oynama.
 * - Kolay: hiç katlamaz, her teklifi kabul eder.
 * - Orta: şansı %72'yi geçince katlar; %28'in altındaysa pes eder.
 * - Zor: %68–%93 arasında katlar (daha iyiyse oynayıp mars arar); %24'ün altında pes eder.
 * Maç puanı (bütün seviyeler): maça bir sayı kalan katlamaz (kazanacağı bir şey yok); küp zaten
 * maçı bitirecek kadar büyükse katlamaz; rakip maça bir sayı kalmışken (Crawford sonrası) geride
 * olan ilk fırsatta katlar, çünkü öndekinin kaybedecek bir şeyi yoktur.
 */
export function decideTurnuva(view: TurnuvaView, level: Level, random: () => number): TavlaMove {
  const cube = view.cube;
  if (cube?.offer != null && cube.offer !== view.me) {
    if (level === "easy") return { type: "take" };
    // Teklif rakipten: sıra onda, onun gözünden şans.
    const theirs = winChance(flip(view.sides[view.me]!));
    const mine = 1 - theirs;
    // Pes edince maç biterse son şansı kullan.
    const losesMatch = view.scores[cube.offer]! + cube.value >= view.rules.matchTo;
    const limit = losesMatch ? 0 : level === "hard" ? 0.24 : 0.28;
    return { type: mine >= limit ? "take" : "drop" };
  }
  if (canDouble(view as TavlaView<{ readonly matchTo: number }>)) {
    const need = view.rules.matchTo - view.scores[view.me]!;
    const theirNeed = view.rules.matchTo - view.scores[1 - view.me]!;
    const value = cube?.value ?? 1;
    if (need <= value) return decideTavla(view as unknown as TavlaView, level, random);
    if (theirNeed === 1 && level !== "easy") return { type: "double" };
    const p = winChance(view.sides[view.me]!);
    // Kolay da katlar ama erken (az öndeyken; kötü katlama): yeni oyuncu kabul/pes adımını görsün.
    const low = level === "hard" ? 0.68 : level === "medium" ? 0.72 : 0.6;
    const high = level === "hard" ? 0.93 : 1;
    if (p > low && p < high) return { type: "double" };
  }
  return decideTavla(view as unknown as TavlaView, level, random);
}
