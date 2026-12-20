/**
 * Masadaki nesnelerin (kart, taş) hareket planı: iki ekran durumu arasındaki fark.
 *
 * Her fiziksel nesne `data-fly="c:H5"` (kart) ya da `data-fly="t:23"` (taş) taşır. Bir değişiklikten
 * önceki ve sonraki konumlar karşılaştırılır:
 *  - aynı anahtar başka bölgede (`data-zone`): nesne oradan buraya kayar ("move"); aynı bölgedeki
 *    kaymalar (elin yeniden açılması, ıstakada sürükleme) bölgenin kendi geçişine bırakılır;
 *  - yeni anahtar: oyunun ipucu nereden geldiğini söylerse oradan uçar ("enter");
 *  - kaybolan anahtar: ipucu nereye gittiğini söylerse oraya uçar ("exit");
 *  - ekranda nesnesi olmayan hareket (rakipten rakibe kapalı kart): "phantom".
 * Saf işlev: DOM'a dokunmaz, test edilir.
 */

/** Ekrandaki yer: merkez, kendi (dönüşsüz) boyutu, toplam dönüş ve ölçek. */
export interface Snap {
  readonly cx: number;
  readonly cy: number;
  readonly w: number;
  readonly h: number;
  /** Derece. */
  readonly rot: number;
  readonly scale: number;
  /** Bulunduğu bölge (`data-zone`: el, yer, ıstaka...): kayma yalnız bölge değişince canlanır. */
  readonly zone: string;
}

/** Çapa: `seat-2` (oyuncu kutusu), `deck`, `center`, `hand`... */
export interface Place {
  readonly anchor: string;
  /** Yolda kapalı (arkası görünür) kart/taş: gelirken açılır, giderken kapanır. */
  readonly faceDown?: boolean;
  /** Elle verilen gecikme (ms, hız ölçeğinden önce); verilmezse aynı çapadan gelenler sırayla. */
  readonly delay?: number;
}

/** Nesnesi ekranda olmayan hareket: kapalı kart/taş bir çapadan ötekine. */
export interface Phantom {
  /** Bir kez oynanır: olay kimliğinden üretilmeli. */
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly kind: "card" | "tile";
  readonly count?: number;
  readonly delay?: number;
}

export interface FlightHints {
  /** Masa yeni açıldı ve el yeni dağıtıldı: ilk çizimde de ekrandakiler gelir (dağıtım). */
  readonly fresh?: boolean;
  origin?(key: string): Place | null;
  dest?(key: string): Place | null;
  readonly extra?: readonly Phantom[];
  /** Bu masada uçuşlar kaç kat yavaş (1 = olağan): göz izlesin diye yavaş oyunlar için. */
  readonly slow?: number;
}

export type Plan =
  | {
      readonly type: "move";
      readonly key: string;
      readonly from: Snap;
      readonly to: Snap;
      readonly delay: number;
    }
  | {
      readonly type: "enter";
      readonly key: string;
      readonly anchor: string;
      readonly to: Snap;
      readonly faceDown: boolean;
      readonly delay: number;
    }
  | {
      readonly type: "exit";
      readonly key: string;
      readonly from: Snap;
      readonly anchor: string;
      readonly faceDown: boolean;
      readonly delay: number;
    }
  | {
      readonly type: "phantom";
      readonly id: string;
      readonly kind: "card" | "tile";
      readonly from: string;
      readonly to: string;
      readonly delay: number;
    };

export interface PlanOptions {
  /** Bundan kısa kayma canlandırılmaz (seçince kalkan kart, küçük kaymalar). */
  readonly minMove: number;
  /** Aynı çapadan art arda gelen/giden nesneler arası (ms, ölçeksiz). */
  readonly stagger: number;
}

export const PLAN_DEFAULTS: PlanOptions = { minMove: 24, stagger: 40 };

export function planFlights(
  prev: ReadonlyMap<string, Snap>,
  next: ReadonlyMap<string, Snap>,
  hints: FlightHints,
  played: ReadonlySet<string>,
  options: PlanOptions = PLAN_DEFAULTS,
): Plan[] {
  const plans: Plan[] = [];
  const order = new Map<string, number>();
  const nextDelay = (group: string, place: Place) => {
    if (place.delay !== undefined) return place.delay;
    const n = order.get(group) ?? 0;
    order.set(group, n + 1);
    return n * options.stagger;
  };
  for (const [key, to] of next) {
    const from = prev.get(key);
    if (from) {
      if (from.zone !== to.zone && Math.hypot(to.cx - from.cx, to.cy - from.cy) >= options.minMove) plans.push({ type: "move", key, from, to, delay: 0 });
      continue;
    }
    const place = hints.origin?.(key);
    if (place)
      plans.push({
        type: "enter",
        key,
        anchor: place.anchor,
        to,
        faceDown: place.faceDown ?? false,
        delay: nextDelay(`in:${place.anchor}`, place),
      });
  }
  for (const [key, from] of prev) {
    if (next.has(key)) continue;
    const place = hints.dest?.(key);
    if (place)
      plans.push({
        type: "exit",
        key,
        from,
        anchor: place.anchor,
        faceDown: place.faceDown ?? false,
        delay: nextDelay(`out:${place.anchor}`, place),
      });
  }
  for (const phantom of hints.extra ?? []) {
    if (played.has(phantom.id)) continue;
    const count = Math.max(1, phantom.count ?? 1);
    for (let i = 0; i < count; i++) {
      plans.push({
        type: "phantom",
        id: phantom.id,
        kind: phantom.kind,
        from: phantom.from,
        to: phantom.to,
        delay: (phantom.delay ?? 0) + i * options.stagger,
      });
    }
  }
  return plans;
}

/** Uçuş süresi (ms, ölçeksiz): kısa yol çabuk, uzun yol biraz daha uzun; üst sınırlı. */
export function flightDuration(distance: number): number {
  return Math.min(420, 160 + distance * 0.22);
}
