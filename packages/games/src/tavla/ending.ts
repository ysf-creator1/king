/**
 * Sonucu kesinleşen oyun (kullanıcı kararı, 26.12.2026): kaybedenin en iyi zarlarla bile yetişemeyeceği an.
 *
 * Tahmin değil, kesin hesap: pullar birbirini geçmişse (kırma ve kapı bitmişse) kazanana hep en kötü zar
 * (2-1), kaybedene hep en iyi zar (6-6) verilir. Ölçüm (500 oyun): "binde beş ihtimal"e razı olmak soruyu
 * ortalama yarım zar atışı öne alıyor; "kesin" sözünden vazgeçmeye değmez.
 */
import { BAR, OFF, pips, type Ending, type TavlaRules, type TurnuvaRules } from "./view.js";

/** Pullar birbirini geçti: kimse kimseyi kıramaz, yolunu kesemez. */
function passed(a: readonly number[], b: readonly number[]): boolean {
  const last = (side: readonly number[]) => side.findLastIndex((n, i) => i > OFF && n > 0);
  return last(a) + last(b) < 25;
}

/**
 * Hep 2-1 atan oyuncu pullarını en geç kaç turda toplar. Her tur 3 hane; tek sayılı hanedeki pula 1 yetmezse
 * 2 ile oynanır ve bir hane boşa gider. Bütün zarların tam hesabıyla aynı çıkar (`tavlaEnding.test.ts`).
 */
export function slowestTurns(me: readonly number[]): number {
  const road = pips(me);
  const odd = me.reduce((sum, n, i) => sum + (i % 2 === 1 ? n : 0), 0);
  let turns = 0;
  while (turns * 3 < road + Math.max(0, odd - turns)) turns++;
  return turns;
}

/** Hep 6-6 atan oyuncu (turda dört kez altı hane) `from` hanesinin yukarısındaki pulları en erken kaç turda `from`a indirir. */
function fastestTurns(me: readonly number[], from: number, extra = 0): number {
  let sixes = extra;
  for (let i = from + 1; i <= BAR; i++) sixes += me[i]! * Math.ceil((i - from) / 6);
  return Math.ceil(sixes / 4);
}

/**
 * Sırası gelen `turn` zar atacakken sonuç kesinleşti mi. Kazanan belli ama mars hâlâ kurtulabiliyorsa (ya da
 * üçlü mars tek marsa inebiliyorsa) null: kaybedenin oynayacak bir şeyi var. Kazanan bu atışta kesin bitiriyorsa
 * da null: sormak oyunu kısaltmaz.
 */
export function settledEnding(sides: readonly (readonly number[])[], turn: number, rules: Partial<TavlaRules & TurnuvaRules>): Pick<Ending, "seat" | "kind"> | null {
  if (!passed(sides[0]!, sides[1]!)) return null;
  for (const seat of [0, 1]) {
    const loser = sides[seat]!;
    const need = slowestTurns(sides[1 - seat]!);
    if (turn !== seat && need <= 1) continue;
    /** Kaybedenin, karşısı bitirmeden önce atabileceği en çok zar. */
    const left = turn === seat ? need : need - 1;
    if (fastestTurns(loser, OFF) <= left) continue;
    if (loser[OFF]! > 0 || (rules.mars === false && !rules.backgammon)) return { seat, kind: "won" };
    // Marstan kurtulmak: hepsi eve girer, biri toplanır.
    if (fastestTurns(loser, 6, 1) <= left) return null;
    if (!rules.backgammon || loser.every((n, i) => i < 19 || n === 0)) return { seat, kind: "mars" };
    return fastestTurns(loser, 18) <= left ? null : { seat, kind: "backgammon" };
  }
  return null;
}
