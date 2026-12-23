/**
 * Kastet yapay zekâsı: yalnız görüşe bakar.
 * - Kolay: yalnız elindeki hazır perleri indirir, arada bir yere işler.
 * - Orta: hazır perleri indirir ve bütün işleyen taşları ekler; konacak bir şey bulamayınca yeri yeniden dizmeyi
 *   ancak arada bir (üç turda bir kadar) akıl eder.
 * - Zor: yerin tamamını yeniden dizerek en çok taşı indiren hamleyi bulur; okeyi ancak eli bitirecekse ya da
 *   gerçekten işe yarıyorsa harcar.
 */
import { type Level } from "../core.js";
import { solve } from "../tiles/solver.js";
import { WILD, faceOf } from "../tiles/tiles.js";
import { arrangeKastet, kastetMeld, tidyKastet } from "./arrange.js";
import { KASTET_AREAS, canDrawKastet, type KastetMove, type KastetView } from "./view.js";

/** Bir okeyi harcamanın bedeli: 20 + sayı değerinde bir taştan fazlasını indirmeli. */
const WILD_COST = 45;
/** Orta seviye, konacak taş bulamadığında yeri yeniden dizmeyi ne sıklıkla düşünür. */
const MEDIUM_INSIGHT = 0.35;

export function decideKastet(view: KastetView, level: Level, random: () => number): KastetMove {
  const { okey, hand } = view;
  const table = view.table.map((g) => [...g.tiles]);
  const idle: KastetMove = canDrawKastet(view) ? { type: "draw" } : { type: "pass" };

  /** Yerin tamamını yeniden dizerek en çok taşı indiren hamle; indirilecek taş yoksa null. */
  const rebuilt = (): KastetMove | null => {
    const all = table.flat();
    const best = arrangeKastet(all, hand, okey, { wildCost: -1 });
    // Okeyle bile olsa eli bitirebiliyorsa bitirir; yoksa okeyi saklar.
    const plan = best && best.used.length === hand.length ? best : arrangeKastet(all, hand, okey, { wildCost: view.pileCount < 12 ? 0.5 : WILD_COST });
    if (!plan || plan.used.length === 0 || plan.groups.length > KASTET_AREAS) return null;
    return { type: "lay", groups: tidyKastet(table, plan.groups, okey) };
  };
  if (level === "hard") return rebuilt() ?? idle;

  if (level === "easy" && random() < 0.25 && idle.type === "draw") return idle;
  const melds = solve(hand, okey, "tiles", false).melds.map((m) => [...m.tiles]);
  let rest = hand.filter((t) => !melds.some((m) => m.includes(t)));
  const groups = [...table, ...melds];
  if (level === "medium" || random() < 0.4) {
    // İşleyen kalmayana kadar ekler (okey hariç).
    for (let again = true; again; ) {
      again = false;
      for (const tile of rest) {
        if (faceOf(tile, okey) === WILD) continue;
        const at = groups.findIndex((g) => kastetMeld([...g, tile], okey) !== null);
        if (at < 0) continue;
        groups[at] = [...kastetMeld([...groups[at]!, tile], okey)!.tiles];
        rest = rest.filter((t) => t !== tile);
        again = true;
      }
    }
  }
  if (level === "medium" && rest.length === hand.length && random() < MEDIUM_INSIGHT) return rebuilt() ?? idle;
  return rest.length === hand.length || groups.length > KASTET_AREAS ? idle : { type: "lay", groups };
}
