import { kastetMeld, rackGroups } from "@king/games";

/**
 * Istakada yan yana duran hazır perler ("Yere indir" ve perin tek sürüklemeyle inmesi). Boşluksuz dizilmiş
 * perler ve perin yanına değen fazla taşlar ayrılır: her yan yana dizide en çok taşı indiren bölünme, eşitse
 * en az parça.
 */
export function readyMelds(slots: readonly (number | null)[], cols: number, okey: number): readonly (readonly number[])[] {
  return rackGroups(slots, cols).flatMap((run) => {
    // best[i]: ilk i taş için en iyi bölünme.
    const best: { readonly count: number; readonly melds: readonly (readonly number[])[] }[] = [{ count: 0, melds: [] }];
    for (let end = 1; end <= run.length; end++) {
      let top = best[end - 1]!;
      for (let from = 0; from <= end - 3; from++) {
        const meld = kastetMeld(run.slice(from, end), okey);
        if (!meld) continue;
        const before = best[from]!;
        const count = before.count + meld.tiles.length;
        if (count > top.count || (count === top.count && before.melds.length + 1 < top.melds.length)) top = { count, melds: [...before.melds, meld.tiles] };
      }
      best.push(top);
    }
    return best[run.length]!.melds;
  });
}
