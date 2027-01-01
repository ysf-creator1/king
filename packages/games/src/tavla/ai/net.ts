/**
 * Tavla değerlendirme ağı: konumdan kazanma, mars ve üçlü mars ihtimalleri.
 *
 * Küçük bir sinir ağı; kendi kendine oynayarak öğrendi (`scripts/tavla-egit.ts`), ağırlıkları `weights.ts`'te.
 * Pullar birbirini geçmişse (koşu) ayrı, daha küçük bir ağ kullanılır.
 *
 * Konum hız için tek dizide: `b[0..25]` zarı atacak oyuncunun, `b[26..51]` karşısının pulları
 * (ikisi de kendi gözünden; 0 toplanan, 25 kırık).
 */
export type Board = Int8Array;

export const HALF = 26;
const BAR = 25;

export const toBoard = (me: readonly number[], op: readonly number[]): Board => {
  const b = new Int8Array(HALF * 2);
  b.set(me, 0);
  b.set(op, HALF);
  return b;
};

/** Aynı konum karşı oyuncunun gözünden. */
export function flipInto(b: Board, out: Board): Board {
  for (let i = 0; i < HALF; i++) {
    out[i] = b[HALF + i]!;
    out[HALF + i] = b[i]!;
  }
  return out;
}

// ——— Hızlı hamle üretimi (view.ts'teki `distinctTurns` ile aynı sonuçlar; testte karşılaştırılır) ———

const HASH = Array.from({ length: HALF * 2 }, (_, i) => {
  // Sabit, karışık sayılar: toplamları konumu ayırt eder (2^53'ü aşmaz).
  let x = Math.imul(i + 1, 0x9e3779b1) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b) >>> 0;
  const y = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x >>> 0) * 32768 + (y >>> 17);
});

/** Bir zarın bütün sonuç konumları; dizi bir sonraki çağrıda yeniden kullanılır. */
export class Replies {
  readonly boards: Board[] = [];
  count = 0;
  private readonly hashes: number[] = [];
  private best = 0;
  private stay = 0;
  private highOnly = false;
  private anyOrder = false;
  private readonly b: Board = new Int8Array(HALF * 2);

  generate(from: Board, d1: number, d2: number, hitRun: boolean): number {
    this.b.set(from);
    this.count = 0;
    this.best = 0;
    this.stay = 0;
    this.highOnly = false;
    // Vur-kaç yasakken kıran pulun gidebileceği yer adımların sırasına bağlıdır: çiftte sıra kısaltması yapılmaz.
    this.anyOrder = false;
    if (!hitRun) for (let to = 1; to <= 6; to++) if (from[HALF + 25 - to] === 1) this.anyOrder = true;
    let hash = 0;
    for (let i = 0; i < HALF * 2; i++) hash += from[i]! * HASH[i]!;
    if (d1 === d2) this.walk(d1, d1, 4, 0, BAR, hash, hitRun);
    else {
      const high = Math.max(d1, d2);
      const low = Math.min(d1, d2);
      this.walk(high, low, 2, 0, BAR, hash, hitRun);
      // Tek zar oynanabiliyorsa büyüğü oynanır: büyükle sonuç varsa küçüğün tek adımları sayılmaz.
      this.highOnly = this.best === 1;
      this.walk(low, high, 2, 0, BAR, hash, hitRun);
    }
    return this.count;
  }

  private add(depth: number, hash: number): void {
    if (depth === 0 || depth < this.best) return;
    if (depth > this.best) {
      this.best = depth;
      this.count = 0;
    } else if (depth === 1 && this.highOnly) return;
    for (let k = 0; k < this.count; k++) if (this.hashes[k] === hash) return;
    (this.boards[this.count] ??= new Int8Array(HALF * 2)).set(this.b);
    this.hashes[this.count++] = hash;
  }

  /** `die` ile bir adım, sonra `other` ile. Çiftte pullar yukarıdan aşağı sırayla oynanır (aynı sonuç bir kez). */
  private walk(die: number, other: number, left: number, depth: number, top: number, hash: number, hitRun: boolean): void {
    if (left === 0) return this.add(depth, hash);
    const b = this.b;
    let moved = false;
    let highest = BAR;
    while (highest > 0 && b[highest] === 0) highest--;
    const first = b[BAR]! > 0 ? BAR : Math.min(top, highest);
    const last = b[BAR]! > 0 ? BAR : 1;
    for (let from = first; from >= last; from--) {
      if (b[from]! <= 0) continue;
      const hitter = b[from] === 1 && ((this.stay >> from) & 1) === 1;
      const to = from - die;
      if (hitter && to > 0 && b[to]! > 0) continue;
      const before = this.stay;
      const nextTop = die === other && !this.anyOrder ? from : BAR;
      if (to <= 0) {
        if (highest > 6 || (to < 0 && highest > from)) continue;
        moved = true;
        b[from]!--;
        b[0]!++;
        if (hitter) this.stay &= ~(1 << from);
        this.walk(other, die, left - 1, depth + 1, nextTop, hash - HASH[from]! + HASH[0]!, hitRun);
        this.stay = before;
        b[0]!--;
        b[from]!++;
        continue;
      }
      const spot = HALF + 25 - to;
      if (b[spot]! >= 2) continue;
      moved = true;
      const hit = b[spot] === 1;
      if (hitter) this.stay = (this.stay & ~(1 << from)) | (1 << to);
      let next = hash - HASH[from]! + HASH[to]!;
      b[from]!--;
      b[to]!++;
      if (hit) {
        b[spot] = 0;
        b[HALF + BAR]!++;
        next += HASH[HALF + BAR]! - HASH[spot]!;
        if (!hitRun && to <= 6) this.stay |= 1 << to;
      }
      this.walk(other, die, left - 1, depth + 1, nextTop, next, hitRun);
      this.stay = before;
      if (hit) {
        b[spot] = 1;
        b[HALF + BAR]!--;
      }
      b[to]!--;
      b[from]!++;
    }
    if (!moved) this.add(depth, hash);
  }
}

// ——— Ağın girdileri ———

const ROLL_WEIGHT: number[] = [];
const ROLL_AT: number[][] = Array.from({ length: 7 }, () => []);
/** `WITH[d]`: içinde d olan bütün zarların maskesi. */
const WITH = [0, 0, 0, 0, 0, 0, 0];
for (let a = 1; a <= 6; a++)
  for (let b = a; b <= 6; b++) {
    const k = ROLL_WEIGHT.length;
    ROLL_AT[a]![b] = ROLL_AT[b]![a] = k;
    ROLL_WEIGHT.push(a === b ? 1 : 2);
    WITH[a]! |= 1 << k;
    WITH[b]! |= 1 << k;
  }

function weigh(mask: number): number {
  let n = 0;
  for (let k = 0; k < 21; k++) if ((mask >> k) & 1) n += ROLL_WEIGHT[k]!;
  return n;
}

/** `m`'den başlayan oyuncu, `o`'dakinin açık pullarından birini 36 zarın kaçında kırar. */
function shots(b: Board, m: number, o: number): number {
  const bar = b[m + BAR]!;
  const open = (p: number) => b[o + 25 - p]! < 2;
  const has = (p: number) => p <= BAR && b[m + p]! > 0 && (bar === 0 || p === BAR);
  let mask = 0;
  for (let p = 1; p <= 24; p++) {
    if (b[o + 25 - p] !== 1) continue;
    for (let d = 1; d <= 6; d++) {
      if (has(p + d)) mask |= WITH[d]!;
      // Tek kırık: bir zarla girip öbürüyle vurmak.
      else if (bar === 1 && p + d < BAR && b[m + p + d]! > 0) for (let e = 1; e <= 6; e++) if (open(BAR - e)) mask |= 1 << ROLL_AT[d]![e]!;
      for (let e = d + 1; e <= 6; e++) if (has(p + d + e) && bar < 2 && (open(p + d) || open(p + e))) mask |= 1 << ROLL_AT[d]![e]!;
      if (bar < 2) for (let n = 2, way = true; n <= 4 && p + n * d <= BAR; n++) {
        way &&= open(p + (n - 1) * d);
        if (way && has(p + n * d)) mask |= 1 << ROLL_AT[d]![d]!;
      }
    }
  }
  return weigh(mask);
}

/** En gerideki pul, önündeki kapıların hepsini 36 zarın kaçında bir turda aşar. */
function escapes(b: Board, o: number, rear: number): number {
  let wall = 0;
  for (let p = Math.max(1, rear - 12); p < rear; p++) if (b[o + 25 - p]! >= 2) {
    wall = p;
    break;
  }
  if (wall === 0) return 36;
  const open = (p: number) => p <= 0 || b[o + 25 - p]! < 2;
  let n = 0;
  for (let d = 1; d <= 6; d++)
    for (let e = d; e <= 6; e++) {
      if (d === e) {
        for (let k = 1; k <= 4 && open(rear - k * d); k++) if (rear - k * d < wall) {
          n++;
          break;
        }
      } else if (rear - d - e < wall ? open(rear - d - e) && (open(rear - d) || open(rear - e)) : false) n += 2;
    }
  return n;
}

const EXTRA = 12;
/** Hane başına 4 girdi × 24 hane × 2 oyuncu, oyuncu başına `EXTRA` özet, ortak 3. */
export const INPUTS = 2 * (24 * 4 + EXTRA) + 3;

export class Encoder {
  readonly index = new Int16Array(INPUTS);
  readonly value = new Float32Array(INPUTS);
  count = 0;
  race = false;

  private put(i: number, v: number): void {
    if (v === 0) return;
    this.index[this.count] = i;
    this.value[this.count++] = v;
  }

  encode(b: Board, hitRun: boolean): void {
    this.count = 0;
    const rear = [0, 0];
    for (let s = 0; s < 2; s++) {
      let i = BAR;
      while (i > 0 && b[s * HALF + i] === 0) i--;
      rear[s] = i;
    }
    this.race = rear[0]! + rear[1]! < 25;
    const roads = [0, 0];
    for (let s = 0; s < 2; s++) {
      const m = s * HALF;
      const at = s * (24 * 4 + EXTRA);
      let road = b[m + BAR]! * BAR;
      let run = 0;
      let prime = 0;
      let home = 0;
      let behind = 0;
      let blots = 0;
      let anchors = 0;
      const front = 25 - rear[1 - s]!;
      for (let p = 1; p <= 24; p++) {
        const n = b[m + p]!;
        if (n === 0) {
          run = 0;
          continue;
        }
        road += n * p;
        const k = at + (p - 1) * 4;
        if (n === 1) {
          this.put(k, 1);
          run = 0;
          blots++;
        } else {
          this.put(k + 1, 1);
          if (n >= 3) this.put(k + 2, 1);
          if (n > 3) this.put(k + 3, (n - 3) / 2);
          if (++run > prime) prime = run;
          if (p <= 6) home++;
          if (p >= 19) anchors++;
        }
        if (p > front) behind += n;
      }
      roads[s] = road;
      const x = at + 24 * 4;
      this.put(x, b[m + BAR]! / 2);
      this.put(x + 1, b[m]! / 15);
      this.put(x + 2, b[m]! > 0 ? 1 : 0);
      this.put(x + 3, road / 100);
      if (this.race) continue;
      this.put(x + 4, home / 4);
      this.put(x + 5, prime / 4);
      this.put(x + 6, shots(b, m, (1 - s) * HALF) / 18);
      this.put(x + 7, escapes(b, (1 - s) * HALF, rear[s]!) / 36);
      this.put(x + 8, rear[s]! / 25);
      this.put(x + 9, behind / 8);
      this.put(x + 10, blots / 4);
      this.put(x + 11, anchors / 2);
    }
    const tail = INPUTS - 3;
    this.put(tail, 1);
    this.put(tail + 1, (roads[1]! - roads[0]!) / 50);
    this.put(tail + 2, hitRun ? 1 : 0);
  }
}

// ——— Ağ ———

/** Çıktılar, zarı atacak oyuncunun gözünden: kazanma, mars ederek, üçlü mars ederek; mars olma, üçlü mars olma. */
export const OUTPUTS = 5;
export const WIN = 0;
export const WIN_MARS = 1;
export const WIN_TRIPLE = 2;
export const LOSE_MARS = 3;
export const LOSE_TRIPLE = 4;

export const weightCount = (hidden: number): number => INPUTS * hidden + (hidden + 1) * OUTPUTS;

export class Net {
  readonly act: Float64Array;
  constructor(
    readonly w: Float32Array,
    readonly hidden: number,
  ) {
    this.act = new Float64Array(hidden);
  }

  run(x: Encoder, out: Float32Array): void {
    const { w, hidden, act } = this;
    act.fill(0);
    for (let k = 0; k < x.count; k++) {
      const v = x.value[k]!;
      const at = x.index[k]! * hidden;
      // Dörder dörder (gizli birim sayısı 4'ün katı): iki kat hızlı.
      for (let h = 0; h < hidden; h += 4) {
        act[h] = act[h]! + v * w[at + h]!;
        act[h + 1] = act[h + 1]! + v * w[at + h + 1]!;
        act[h + 2] = act[h + 2]! + v * w[at + h + 2]!;
        act[h + 3] = act[h + 3]! + v * w[at + h + 3]!;
      }
    }
    for (let h = 0; h < hidden; h++) act[h] = act[h]! / (1 + Math.abs(act[h]!));
    const base = INPUTS * hidden;
    for (let o = 0; o < OUTPUTS; o++) {
      const at = base + o * (hidden + 1);
      let sum = w[at + hidden]!;
      for (let h = 0; h < hidden; h++) sum += act[h]! * w[at + h]!;
      out[o] = 1 / (1 + Math.exp(-sum));
    }
  }
}

/** Biten oyunun ya da ağın değeri: zarı atacak oyuncunun ihtimalleri. */
export class Judge {
  readonly x = new Encoder();
  constructor(
    readonly contact: Net,
    readonly race: Net,
  ) {}

  run(b: Board, hitRun: boolean, out: Float32Array): void {
    // Sıra bendeyken karşı taraf 15 pulu toplamışsa oyunu kaybetmişimdir.
    if (b[HALF] === 15) {
      out.fill(0);
      if (b[0] === 0) {
        out[LOSE_MARS] = 1;
        for (let p = 19; p <= BAR; p++) if (b[p]! > 0) out[LOSE_TRIPLE] = 1;
      }
      return;
    }
    this.x.encode(b, hitRun);
    (this.x.race ? this.race : this.contact).run(this.x, out);
    // Pul toplamış oyuncu mars olmaz.
    if (b[0]! > 0) out[LOSE_MARS] = out[LOSE_TRIPLE] = 0;
    if (b[HALF]! > 0) out[WIN_MARS] = out[WIN_TRIPLE] = 0;
  }
}
