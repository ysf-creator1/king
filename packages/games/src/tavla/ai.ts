/**
 * Tavla yapay zekâsı (her şey açık; zar gizli değil, gelecekteki zar bilinmez).
 * - Kolay: çoğu zaman rastgele, bazen Orta gibi oynar.
 * - Orta: oynanabilecek her sıranın sonucunu değerlendirir (yol farkı, açık pul riski, kapılar, kırık pullar).
 * - Zor: en iyi birkaç sıra için rakibin 21 zar ihtimalini ve en iyi cevabını hesaba katar.
 */
import { pickRandom, type Level } from "../core.js";
import { BAR, OFF, distinctTurns, pips, type Side, type TavlaMove, type TavlaView } from "./view.js";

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
function lookahead(after: Side): number {
  const theirs = flip(after);
  let total = 0;
  for (const [a, b, w] of ROLLS) {
    const replies = distinctTurns(theirs, [a, b]);
    // Oynayamazsa konum aynı kalır: sıra yine bende, değeri benim gözümden.
    const best = replies.length === 0 ? evaluate(after) : -Math.max(...replies.map((t) => evaluate(t.result)));
    total += best * w;
  }
  return total / 36;
}

export function decideTavla(view: TavlaView, level: Level, random: () => number): TavlaMove {
  if (view.step === "roll") return { type: "roll" };
  const side = view.sides[view.me]!;
  const turns = distinctTurns(side, view.dice);
  if (turns.length === 0) return { type: "play", steps: [] };
  if (level === "easy" && random() < 0.35) return { type: "play", steps: pickRandom(turns, random).steps };
  const ranked = turns.map((t) => ({ t, v: evaluate(t.result) + (level === "easy" ? random() * 20 : random() * 0.01) })).sort((a, b) => b.v - a.v);
  if (level !== "hard") return { type: "play", steps: ranked[0]!.t.steps };
  const best = ranked.slice(0, 6).map(({ t }) => ({ t, v: lookahead(t.result) })).reduce((a, b) => (b.v > a.v ? b : a));
  return { type: "play", steps: best.t.steps };
}
