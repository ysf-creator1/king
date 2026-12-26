import { kastetMeld } from "@king/games";
import { meldsInRack } from "../meldsInRack";

/**
 * Istakada yan yana duran hazır perler ("Yere indir" ve perin tek sürüklemeyle inmesi). Boşluksuz dizilmiş
 * perler ve perin yanına değen fazla taşlar ayrılır: her yan yana dizide en çok taşı indiren bölünme.
 */
export function readyMelds(slots: readonly (number | null)[], cols: number, okey: number): readonly (readonly number[])[] {
  return meldsInRack(slots, cols, (tiles) => {
    const meld = kastetMeld(tiles, okey);
    return meld && { meld: meld.tiles, value: meld.tiles.length };
  });
}
