import { rackGroups, type Slots } from "@king/games";

/**
 * Yan yana duran taşların içindeki perler: araya boşluk gerekmez, perin yanına değen fazla taş dışarıda kalır.
 * `read` bir taş dizisini per olarak okur (değilse null) ve değerini verir; her dizide toplam değeri en çok olan
 * bölünme seçilir, eşitse en az parça.
 */
export function meldsInRack<T>(slots: Slots, cols: number, read: (tiles: readonly number[]) => { readonly meld: T; readonly value: number } | null): T[] {
  return rackGroups(slots, cols).flatMap((run) => {
    // best[i]: ilk i taş için en iyi bölünme.
    const best: { readonly value: number; readonly melds: readonly T[] }[] = [{ value: 0, melds: [] }];
    for (let end = 1; end <= run.length; end++) {
      let top = best[end - 1]!;
      for (let from = 0; from <= end - 3; from++) {
        const found = read(run.slice(from, end));
        if (!found) continue;
        const before = best[from]!;
        const value = before.value + found.value;
        if (value > top.value || (value === top.value && before.melds.length + 1 < top.melds.length)) top = { value, melds: [...before.melds, found.meld] };
      }
      best.push(top);
    }
    return best[run.length]!.melds;
  });
}
