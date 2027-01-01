/**
 * Tavla ağını eğitir: kendi kendine oynar, tahminini sonraki konumun tahminine yaklaştırır (TD öğrenme).
 *
 * `npm run tavla-egit -w @king/games -- KLASÖR [td=6] [ince=15] [isci=6] [gizli=64] [kosu=24]`
 *   td:   ilk bölüm, dakika (hızlı: atılan zarla ilerler)
 *   ince: ikinci bölüm, dakika (hedef, sonraki 21 zarın hepsinin ortalaması)
 * KLASÖR'de `agirlik.bin` varsa oradan sürer. Sonunda `npm run tavla-agirlik -w @king/games -- KLASÖR` ile pakete yazılır.
 */
import { createRandom } from "@king/engine";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Worker, isMainThread, workerData } from "node:worker_threads";
import { HALF, INPUTS, Judge, LOSE_MARS, LOSE_TRIPLE, Net, OUTPUTS, Replies, WIN, WIN_MARS, WIN_TRIPLE, flipInto, toBoard, weightCount, type Board } from "../src/tavla/ai/net.js";
import { startSide } from "../src/tavla/view.js";

interface Setup {
  readonly shared: SharedArrayBuffer;
  readonly counter: SharedArrayBuffer;
  readonly hidden: number;
  readonly race: number;
  readonly seed: number;
  readonly td: number;
  readonly fine: number;
}

if (isMainThread) {
  const [dir = "tavla-egitim", ...rest] = process.argv.slice(2);
  const option = (name: string, fallback: number) => Number(rest.find((r) => r.startsWith(`${name}=`))?.split("=")[1] ?? fallback);
  const hidden = option("gizli", 64);
  const race = option("kosu", 24);
  const td = option("td", 6) * 60_000;
  const fine = option("ince", 15) * 60_000;
  const total = weightCount(hidden) + weightCount(race);
  const shared = new SharedArrayBuffer(total * 4);
  const w = new Float32Array(shared);
  const file = `${dir}/agirlik.bin`;
  mkdirSync(dir, { recursive: true });
  const random = createRandom(7);
  if (existsSync(file)) w.set(new Float32Array(readFileSync(file).buffer.slice(0, total * 4)));
  else w.forEach((_, i) => (w[i] = (random() - 0.5) * 0.2));
  const counter = new SharedArrayBuffer(4 * 2);
  const count = new Int32Array(counter);
  const save = () => {
    writeFileSync(`${dir}/ayar.json`, JSON.stringify({ hidden, race }));
    writeFileSync(file, Buffer.from(Float32Array.from(w).buffer));
  };
  const t0 = Date.now();
  const workers = Array.from({ length: option("isci", 6) }, (_, i) => new Worker(new URL(import.meta.url), { workerData: { shared, counter, hidden, race, seed: 1000 + i + (Date.now() % 1e6) * 10, td, fine } satisfies Setup }));
  const timer = setInterval(() => {
    save();
    console.log(`${((Date.now() - t0) / 60_000).toFixed(1)} dk: ${count[0]} oyun, ${count[1]} konum`);
  }, 60_000);
  void Promise.all(workers.map((worker) => new Promise<void>((done, fail) => worker.once("exit", () => done()).once("error", fail)))).then(() => {
    clearInterval(timer);
    save();
    console.log(`bitti: ${count[0]} oyun, ${count[1]} konum`);
  });
} else train(workerData as Setup);

function train({ shared, counter, hidden, race, seed, td, fine }: Setup): void {
  const all = new Float32Array(shared);
  const count = new Int32Array(counter);
  const judge = new Judge(new Net(all.subarray(0, weightCount(hidden)), hidden), new Net(all.subarray(weightCount(hidden)), race));
  const random = createRandom(seed);
  const replies = new Replies();
  const turned: Board = new Int8Array(HALF * 2);
  const out = new Float32Array(OUTPUTS);
  const pick = new Float32Array(OUTPUTS);
  const back = new Float64Array(Math.max(hidden, race));
  const die = () => 1 + Math.floor(random() * 6);

  /** Ağı bu konumda hedefe doğru bir adım iter. */
  const learn = (b: Board, hitRun: boolean, target: Float32Array, rate: number) => {
    judge.run(b, hitRun, out);
    const x = judge.x;
    const net = x.race ? judge.race : judge.contact;
    const { w, hidden: H, act } = net;
    back.fill(0);
    const base = INPUTS * H;
    for (let o = 0; o < OUTPUTS; o++) {
      if ((o === LOSE_MARS || o === LOSE_TRIPLE) && b[0]! > 0) continue;
      if ((o === WIN_MARS || o === WIN_TRIPLE) && b[HALF]! > 0) continue;
      const delta = (target[o]! - out[o]!) * rate;
      const at = base + o * (H + 1);
      for (let h = 0; h < H; h++) {
        back[h]! += delta * w[at + h]!;
        w[at + h]! += delta * act[h]!;
      }
      w[at + H]! += delta;
    }
    for (let h = 0; h < H; h++) back[h] = back[h]! * (1 - Math.abs(act[h]!)) ** 2;
    for (let k = 0; k < x.count; k++) {
      const v = x.value[k]!;
      const at = x.index[k]! * H;
      for (let h = 0; h < H; h++) w[at + h]! += v * back[h]!;
    }
  };

  /** Hamleyi bitirenin gözünden değer; `out` karşının (zarı atacak olanın) ihtimalleri. `best` en iyisini karşının gözünden tutar. */
  const choose = (from: Board, d1: number, d2: number, hitRun: boolean, triple: number, noise: number, best: Float32Array): Board | null => {
    const n = replies.generate(from, d1, d2, hitRun);
    let top = -Infinity;
    let chosen: Board | null = null;
    for (let k = 0; k < (n === 0 ? 1 : n); k++) {
      const after = n === 0 ? from : replies.boards[k]!;
      judge.run(flipInto(after, turned), hitRun, out);
      const value = -(2 * out[WIN]! - 1 + out[WIN_MARS]! - out[LOSE_MARS]! + triple * (out[WIN_TRIPLE]! - out[LOSE_TRIPLE]!)) + (noise > 0 ? (random() - 0.5) * noise : 0);
      if (value > top) {
        top = value;
        chosen = n === 0 ? null : after;
        best.set(out);
      }
    }
    return chosen;
  };

  /** Karşının ihtimallerini benimkilere çevirir. */
  const swap = (p: Float32Array): Float32Array => {
    p[WIN] = 1 - p[WIN]!;
    for (const [a, b] of [[WIN_MARS, LOSE_MARS], [WIN_TRIPLE, LOSE_TRIPLE]] as const) {
      const t = p[a]!;
      p[a] = p[b]!;
      p[b] = t;
    }
    return p;
  };

  const t0 = Date.now();
  let now = t0;
  while (now - t0 < td + fine) {
    now = Date.now();
    const first = now - t0 < td;
    const part = first ? (now - t0) / td : (now - t0 - td) / fine;
    const rate = first ? 0.02 * (1 - 0.8 * part) : 0.006 * (1 - 0.85 * part);
    // Yarısı düz tavla (vur-kaç yasak, üçlü mars yok), yarısı turnuva kuralı. Kimi oyun dağınık oynanır: her türlü konum görülsün.
    const hitRun = random() < 0.5;
    const triple = hitRun ? 1 : 0;
    const noise = random() < 0.25 ? random() * 0.5 : 0;
    const path: Board[] = [];
    let board = toBoard(startSide(), startSide());
    while (board[HALF]! < 15 && path.length < 400) {
      path.push(board);
      if (!first) {
        // Hedef: 21 zarın her birinde en iyi hamleden sonraki tahminlerin ortalaması.
        const target = new Float32Array(OUTPUTS);
        for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) {
          choose(board, a, b, hitRun, triple, 0, pick);
          swap(pick);
          for (let o = 0; o < OUTPUTS; o++) target[o]! += (pick[o]! * (a === b ? 1 : 2)) / 36;
        }
        learn(board, hitRun, target, rate);
      }
      const next = choose(board, die(), die(), hitRun, triple, noise, pick);
      board = flipInto(next ?? board, new Int8Array(HALF * 2));
    }
    Atomics.add(count, 0, 1);
    Atomics.add(count, 1, path.length);
    if (!first) continue;
    // Oyun bitince sondan başa: hedef, sonraki konumun tahmini ile gerçek gidişin karışımı.
    const target = new Float32Array(OUTPUTS);
    judge.run(board, hitRun, target);
    for (let i = path.length - 1; i >= 0; i--) {
      swap(target);
      learn(path[i]!, hitRun, target, rate);
      judge.run(path[i]!, hitRun, out);
      for (let o = 0; o < OUTPUTS; o++) target[o] = 0.7 * target[o]! + 0.3 * out[o]!;
    }
  }
}
