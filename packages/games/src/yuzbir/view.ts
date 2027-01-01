/** 101: görüş, hamleler ve görüşten çıkarılabilen her şey. Yapay zekâ ve ekran yalnız bunu görür. */
import { isIndex, isRecord, type BaseView, type RuleField } from "../core.js";
import { WILD, colorOfKind, faceOf, isPair, isTile, meldPoints, numberOfKind, toMeld } from "../tiles/tiles.js";

export interface YuzBirRules {
  /** Kaç el oynanır; sonunda en az puanı olan kazanır. */
  readonly rounds: number;
  /** Her açan, öncekinden en az 1 fazla puanla (çiftte 1 fazla çiftle) açar. */
  readonly rising: boolean;
  /** Karşılıklı iki eş. */
  readonly partners: boolean;
  /** Okey ya da yerdeki pere işleyen taş atana 100 ceza. */
  readonly tilePenalty: boolean;
}

export const YUZBIR_FIELDS: readonly RuleField<YuzBirRules>[] = [
  { key: "rounds", kind: "choice", options: [1, 3, 5, 7, 11], fallback: 5 },
  { key: "tilePenalty", kind: "toggle", fallback: true },
  { key: "rising", kind: "toggle", fallback: false },
  { key: "partners", kind: "toggle", fallback: false },
];

export const OPEN_POINTS = 101;
export const OPEN_PAIRS = 5;
/** Bütün cezalar ve bitiş ödülü düz 100 (masalarda 101 de denir; kullanıcı hesap kolay olsun diye 100 seçti). */
export const FINE = 100;
export const NOT_OPENED = 200;
/** Yerdeki okeyini başkasına kaptırana yazılan ceza. */
export const OKEY_LOST = FINE;

export type OpenKind = "melds" | "pairs";

export interface TableMeld {
  readonly id: number;
  readonly seat: number;
  readonly type: "run" | "set" | "pair";
  readonly tiles: readonly number[];
  readonly faces: readonly number[];
  /** Seriye bu turda işlenen taş sayısı, uca göre (`END_LIMIT`, `MELD_LIMIT`); taş atılınca silinir. */
  readonly added?: { readonly start: number; readonly end: number };
}

export type MeldEnd = "start" | "end";

/** Bir turda serinin aynı ucuna en çok 2, iki ucuna toplam en çok 3 taş işlenir (kullanıcı kararı, 1.1.2027). */
export const END_LIMIT = 2;
export const MELD_LIMIT = 3;

export type YuzBirMove =
  | { readonly type: "draw"; readonly from: "pile" | "left" }
  /** Soldan alınan taş kullanılamadı: geri konur, ortadan çekilir. */
  | { readonly type: "putBack" }
  /** Perleri (ya da çiftleri) yere koyar; ilk seferi el açmaktır. */
  | { readonly type: "lay"; readonly groups: readonly (readonly number[])[] }
  /** Yerdeki pere taş işler. */
  | { readonly type: "add"; readonly tile: number; readonly meld: number; readonly end: MeldEnd }
  /** Yerdeki perde okeyin tuttuğu gerçek taşı koyup okeyi ele alır. */
  | { readonly type: "swap"; readonly tile: number; readonly meld: number }
  /** Bu turda yere yapılan son işi (indirme, işleme, okey alma) geri alır; taş atılınca alınamaz. */
  | { readonly type: "undo" }
  | { readonly type: "discard"; readonly tile: number };

/** Bir turda en çok bu kadar geri alınır: çevrimiçinde işle–geri al ile masa oyalanamasın. */
export const MAX_UNDOS = 10;

export interface YuzBirView extends BaseView<YuzBirRules> {
  readonly step: "draw" | "play";
  readonly hand: readonly number[];
  readonly handCounts: readonly number[];
  readonly indicator: number;
  readonly okey: number;
  readonly pileCount: number;
  readonly discards: readonly (readonly number[])[];
  readonly table: readonly TableMeld[];
  readonly opened: readonly (OpenKind | null)[];
  /** Açmak için gereken en az puan ve çift (katlamalıda artar). */
  readonly need: { readonly points: number; readonly pairs: number };
  /** Bu elde yazılan cezalar. */
  readonly fines: readonly number[];
  /** Bu turda çekilen taş (yalnız kendi sıranda). */
  readonly drawn: number | null;
  /** Soldan alınan ve bu turda yere inmesi gereken taş. */
  readonly must: number | null;
  /** Bu tur soldaki taş geri kondu: yeniden alınamaz. */
  readonly declined: boolean;
  /** Sıradaki oyuncu bu turda yere yaptığı son işi geri alabilir. */
  readonly canUndo: boolean;
}

/** Taşın elde kalınca yazılan puanı: okey 100, sahte okey okeyin sayısı. */
export function tilePoints(tile: number, okey: number): number {
  const face = faceOf(tile, okey);
  return face === WILD ? FINE : numberOfKind(face);
}

export const handPoints = (hand: readonly number[], okey: number): number => hand.reduce((sum, t) => sum + tilePoints(t, okey), 0);

/** Serinin bu ucuna bu turda daha taş işlenebilir mi. */
function roomAt({ added }: TableMeld, end: MeldEnd): boolean {
  return added === undefined || (added[end] < END_LIMIT && added.start + added.end < MELD_LIMIT);
}

/** Taş yerdeki perin hangi ucuna işler (bu turun işleme sınırı dolan uç sayılmaz). */
export function placesFor(meld: TableMeld, tile: number, okey: number): MeldEnd[] {
  if (meld.type === "pair") return [];
  const face = faceOf(tile, okey);
  if (meld.type === "set") {
    if (meld.faces.length >= 4) return [];
    // Renk denetimi yalnız gerçek taşlara bakar: okey eksik renklerden hangisi gelirse onu bırakır.
    const real = meld.tiles.map((t) => faceOf(t, okey)).filter((f) => f !== WILD);
    const fits = face === WILD || (numberOfKind(face) === numberOfKind(meld.faces[0]!) && !real.some((f) => colorOfKind(f) === colorOfKind(face)));
    return fits ? ["end"] : [];
  }
  const [first, last] = [meld.faces[0]!, meld.faces.at(-1)!];
  const out: MeldEnd[] = [];
  if (numberOfKind(last) < 13 && (face === WILD || face === last + 1) && roomAt(meld, "end")) out.push("end");
  if (numberOfKind(first) > 1 && (face === WILD || face === first - 1) && roomAt(meld, "start")) out.push("start");
  return out;
}

/** Taş bu pere uyuyor ama bu turun işleme sınırı dolduğu için şimdi konamıyor. */
export function limitReached(meld: TableMeld, tile: number, okey: number): boolean {
  return meld.added !== undefined && placesFor(meld, tile, okey).length === 0 && placesFor({ ...meld, added: { start: 0, end: 0 } }, tile, okey).length > 0;
}

/** Kütün yüzleri: gerçek taş kendi rengini, okey(ler) kalan renkleri tutar. */
function setFaces(tiles: readonly number[], number: number, okey: number): number[] {
  const used = new Set(tiles.map((t) => faceOf(t, okey)).filter((f) => f !== WILD).map(colorOfKind));
  const spare = [0, 1, 2, 3].filter((c) => !used.has(c));
  return tiles.map((t) => (faceOf(t, okey) === WILD ? spare.shift()! * 13 + number - 1 : faceOf(t, okey)));
}

/** Pere taş ekler (yeri `placesFor` ile doğrulanmış olmalı). */
export function extendMeld(meld: TableMeld, tile: number, end: MeldEnd, okey: number): TableMeld {
  if (meld.type === "set") {
    const tiles = [...meld.tiles, tile];
    return { ...meld, tiles, faces: setFaces(tiles, numberOfKind(meld.faces[0]!), okey) };
  }
  const before = meld.added ?? { start: 0, end: 0 };
  const added = { ...before, [end]: before[end] + 1 };
  return end === "end"
    ? { ...meld, added, tiles: [...meld.tiles, tile], faces: [...meld.faces, meld.faces.at(-1)! + 1] }
    : { ...meld, added, tiles: [tile, ...meld.tiles], faces: [meld.faces[0]! - 1, ...meld.faces] };
}

export interface Laying {
  readonly kind: OpenKind;
  readonly melds: readonly Omit<TableMeld, "id" | "seat">[];
  /** Perlerin sayı toplamı. */
  readonly points: number;
}

/** Gruplar geçerli perler ya da geçerli çiftler mi (karışık olamaz); değilse null. */
export function readGroups(groups: readonly (readonly number[])[], okey: number): Laying | null {
  if (groups.length === 0) return null;
  if (groups.every((g) => g.length === 2)) {
    if (!groups.every(([a, b]) => isPair(a!, b!, okey))) return null;
    return {
      kind: "pairs",
      points: 0,
      melds: groups.map((g) => {
        const real = g.map((t) => faceOf(t, okey)).find((f) => f !== WILD) ?? okey;
        return { type: "pair" as const, tiles: [...g], faces: [real, real] };
      }),
    };
  }
  const melds = groups.map((g) => toMeld(g, okey, false));
  if (melds.some((m) => m === null)) return null;
  return { kind: "melds", melds: melds.map((m) => ({ ...m! })), points: melds.reduce((sum, m) => sum + meldPoints(m!), 0) };
}

type LayView = Pick<YuzBirView, "hand" | "okey" | "need" | "opened" | "me" | "must">;

/** Bu gruplar şimdi yere konabilir mi; konamıyorsa nedeni. */
export function layProblem(view: LayView, groups: readonly (readonly number[])[]): "groups" | "kind" | "need" | "must" | "last" | null {
  const laying = readGroups(groups, view.okey);
  const tiles = groups.flat();
  if (laying === null || new Set(tiles).size !== tiles.length || tiles.some((t) => !view.hand.includes(t))) return "groups";
  // Son taş atılarak bitilir: elde en az bir taş kalmalı.
  if (tiles.length >= view.hand.length) return "last";
  const open = view.opened[view.me] ?? null;
  // Per açan da yerde çift açan varken çift indirebilir; çift açan per indiremez.
  if (open !== null) return open === laying.kind || (laying.kind === "pairs" && view.opened.includes("pairs")) ? null : "kind";
  const enough = laying.kind === "pairs" ? groups.length >= view.need.pairs : laying.points >= view.need.points;
  // Elden bitme: bütün taşlar bir kerede iniyorsa 101 aranmaz.
  if (!enough && tiles.length !== view.hand.length - 1) return "need";
  return view.must !== null && !tiles.includes(view.must) ? "must" : null;
}

/**
 * Açmış oyuncunun şimdi indirebileceği çiftler: eldeki aynı taş ikilileri (okey hariç; okey eşsiz çifte saklanmaz).
 * Son taş atılmak için elde kalır. İndirilemiyorsa (açmamış, ya da per açmış ve yerde çift yok) null.
 */
export function handPairs(view: LayView): number[][] | null {
  if ((view.opened[view.me] ?? null) === null) return null;
  const single = new Map<number, number>();
  const pairs: number[][] = [];
  for (const tile of view.hand) {
    const face = faceOf(tile, view.okey);
    if (face === WILD) continue;
    const mate = single.get(face);
    if (mate === undefined) single.set(face, tile);
    else {
      pairs.push([mate, tile]);
      single.delete(face);
    }
  }
  if (pairs.length * 2 >= view.hand.length) pairs.pop();
  return pairs.length > 0 && layProblem(view, pairs) === null ? pairs : null;
}

/**
 * Bu taş yerdeki perdeki bir okeyin yerine geçer mi; geçerse alınacak okey. Seride taş okeyin tuttuğu
 * taşın aynısı olmalı (çiftte eşinin aynısı); kütte okey ancak dört renk tamamlanınca alınır (dört taşlık kütte eksik renk).
 */
export function swapFor(meld: TableMeld, tile: number, okey: number): number | null {
  const face = faceOf(tile, okey);
  if (face === WILD) return null;
  const wilds = meld.tiles.filter((t) => faceOf(t, okey) === WILD);
  if (wilds.length === 0) return null;
  if (meld.type === "pair") return meld.faces[0] === face ? wilds[0]! : null;
  if (meld.type === "run") {
    const at = meld.tiles.findIndex((t, i) => faceOf(t, okey) === WILD && meld.faces[i] === face);
    return at === -1 ? null : meld.tiles[at]!;
  }
  if (meld.tiles.length < 4 || numberOfKind(face) !== numberOfKind(meld.faces[0]!)) return null;
  const real = meld.tiles.map((t) => faceOf(t, okey)).filter((f) => f !== WILD);
  return real.some((f) => colorOfKind(f) === colorOfKind(face)) ? null : wilds[0]!;
}

/** Okeyi gerçek taşla değiştirir (`swapFor` ile doğrulanmış olmalı). */
export function swapMeld(meld: TableMeld, tile: number, wild: number, okey: number): TableMeld {
  const tiles = meld.tiles.map((t) => (t === wild ? tile : t));
  if (meld.type !== "set") return { ...meld, tiles };
  // Kütte kalan okey(ler) eksik renkleri tutar.
  return { ...meld, tiles, faces: setFaces(tiles, numberOfKind(meld.faces[0]!), okey) };
}

/** Yerde bu taşla okeyi alınabilen ilk per. */
export function swappableMeld(table: readonly TableMeld[], tile: number, okey: number): TableMeld | null {
  return table.find((meld) => swapFor(meld, tile, okey) !== null) ?? null;
}

/** Yerde bu taşın işlediği ilk per. */
export function fittingMeld(table: readonly TableMeld[], tile: number, okey: number): { meld: TableMeld; end: MeldEnd } | null {
  for (const meld of table) {
    const [end] = placesFor(meld, tile, okey);
    if (end !== undefined) return { meld, end };
  }
  return null;
}

export interface ChainStep {
  readonly tile: number;
  readonly end: MeldEnd;
}

/**
 * Istakada yan yana duran taşlar (`group`) okeyin yardımıyla bu seriye sırayla işler mi: yerde 7-8-9 varken okey ile 11
 * (okey 10 olur). Taşların yazılış sırası önemli değil. Okey boşa gitmesin: son konan gerçek taştır ve okeysiz
 * işlemeyen bir taş vardır. İşlemiyorsa null.
 */
export function chainOnto(meld: TableMeld, group: readonly number[], okey: number): ChainStep[] | null {
  const wild = (tile: number) => faceOf(tile, okey) === WILD;
  if (meld.type !== "run" || !group.some(wild) || group.every((t) => wild(t) || placesFor(meld, t, okey).length > 0)) return null;
  const walk = (at: TableMeld, rest: readonly number[], end: MeldEnd): ChainStep[] | null => {
    if (rest.length === 0) return [];
    // Önce gerçek taş: okey yalnız boşluğu doldurur.
    for (const tile of [...rest].sort((a, b) => Number(wild(a)) - Number(wild(b)))) {
      if ((rest.length === 1 && wild(tile)) || !placesFor(at, tile, okey).includes(end)) continue;
      const more = walk(extendMeld(at, tile, end, okey), rest.filter((t) => t !== tile), end);
      if (more) return [{ tile, end }, ...more];
    }
    return null;
  };
  return walk(meld, group, "end") ?? walk(meld, group, "start");
}

/** Istakadaki gruplardan (yan yana taşlar) okeyle yere işleyen ilk parça ve perler; uzun parça önce. Elde bir taş kalır. */
export function rackChains(table: readonly TableMeld[], groups: readonly (readonly number[])[], okey: number, handSize: number): { meld: TableMeld; steps: ChainStep[] }[] {
  for (const group of groups)
    for (let size = Math.min(group.length, handSize - 1); size >= 2; size--)
      for (let from = 0; from + size <= group.length; from++) {
        const part = group.slice(from, from + size);
        const found = table.flatMap((meld) => {
          const steps = chainOnto(meld, part, okey);
          return steps ? [{ meld, steps }] : [];
        });
        if (found.length > 0) return found;
      }
  return [];
}

/**
 * Bu taşı atmanın cezası (eli bitiren son taşta yok). Yerdeki okeyin yerine geçen taş da işler sayılır ("swap"):
 * atan elini açmış olsun olmasın yazılır (oyuncu notu, kullanıcı kararı, 27.12.2026).
 */
export function discardFine(view: Pick<YuzBirView, "hand" | "okey" | "table" | "rules">, tile: number): "okey" | "fits" | "swap" | null {
  if (!view.rules.tilePenalty || view.hand.length === 1) return null;
  if (faceOf(tile, view.okey) === WILD) return "okey";
  if (fittingMeld(view.table, tile, view.okey) !== null) return "fits";
  return swappableMeld(view.table, tile, view.okey) === null ? null : "swap";
}

/** Solumdaki oyuncunun attığı, alabileceğim taş. */
export function leftDiscard(view: Pick<YuzBirView, "me" | "players" | "discards" | "declined">): number | null {
  if (view.declined) return null;
  return view.discards[(view.me + view.players - 1) % view.players]!.at(-1) ?? null;
}

export const partnerOf = (seat: number): number => (seat + 2) % 4;

export function parseYuzBirMove(raw: unknown): YuzBirMove | null {
  if (!isRecord(raw)) return null;
  switch (raw.type) {
    case "draw":
      return raw.from === "pile" || raw.from === "left" ? { type: "draw", from: raw.from } : null;
    case "putBack":
      return { type: "putBack" };
    case "undo":
      return { type: "undo" };
    case "lay": {
      const groups = raw.groups;
      if (!Array.isArray(groups) || groups.length === 0 || groups.length > 11) return null;
      if (!groups.every((g): g is number[] => Array.isArray(g) && g.length >= 2 && g.length <= 13 && g.every(isTile))) return null;
      return { type: "lay", groups: groups.map((g) => [...g]) };
    }
    case "add":
      if (!isTile(raw.tile) || !isIndex(raw.meld, 1000) || (raw.end !== "start" && raw.end !== "end")) return null;
      return { type: "add", tile: raw.tile, meld: raw.meld, end: raw.end };
    case "swap":
      return isTile(raw.tile) && isIndex(raw.meld, 1000) ? { type: "swap", tile: raw.tile, meld: raw.meld } : null;
    case "discard":
      return isTile(raw.tile) ? { type: "discard", tile: raw.tile } : null;
    default:
      return null;
  }
}

