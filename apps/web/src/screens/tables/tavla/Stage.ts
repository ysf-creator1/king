/**
 * Tavla tahtasındaki hareketler: pullar, zarlar, fincan ve zarın adı. React yalnız "ne oldu"yu bildirir
 * (`update`); burası olayları sırayla oynatır: önce zar durur, sonra pullar birer birer gider, kırılan pul
 * ortaya uçar. Hareket kapalıyken (`scale` 0) her şey beklemeden yerine geçer.
 *
 * Süreler temel hızdadır ve `scale` ile çarpılır (game/motion.ts). Beklemeler `setTimeout` iledir: arka
 * plandaki sekmede canlandırmalar durur, oyun takılmasın.
 */
import { BAR, OFF, startSide, type GameEvent, type Side, type Step } from "@king/games";
import { playKnock } from "../../../game/feedback";
import type { TavlaDice } from "../../../game/settings";
import { diceSpot, spot, type Geometry, type Owner, type Spot } from "./layout";
import m from "./Stage.module.css";

interface Piece {
  readonly el: HTMLElement;
  readonly disc: HTMLElement;
  readonly count: HTMLElement;
  readonly owner: Owner;
  at: number;
  pos: Spot;
  busy: boolean;
}

interface DieBox {
  readonly el: HTMLElement;
  readonly lift: HTMLElement;
  readonly cube: HTMLElement;
  readonly value: number;
  readonly tilt: number;
  readonly owner: Owner;
  slot: number;
  of: number;
  readonly shift: number;
}

export interface StageLook {
  readonly geo: Geometry;
  readonly scale: number;
  readonly sound: boolean;
  /** Pul havadan mı gider (kapalıyken kayar). */
  readonly air: boolean;
  readonly dice: TavlaDice;
  /** Zarın adı; kapalıysa null. */
  nameOf(a: number, b: number): string | null;
}

export interface StageInput {
  readonly events: readonly GameEvent[];
  readonly me: number;
  /** Tur anahtarı: değişince `done` yeniden başlar. */
  readonly key: string;
  readonly done: readonly Step[];
  readonly side: Side;
  /** Şu an masadaki (atılmış, oynanmayı bekleyen) zar varsa sahibi. */
  readonly rolled: Owner | null;
  readonly dice: readonly number[];
}

interface Point {
  readonly x: number;
  readonly y: number;
}

type Job = () => void | Promise<void>;

const FACES: Readonly<Record<number, string>> = { 1: "", 6: "rotateY(180deg)", 3: "rotateY(90deg)", 4: "rotateY(-90deg)", 2: "rotateX(90deg)", 5: "rotateX(-90deg)" };
/** Sayıyı öne getiren dönüş. */
const TURNS: Readonly<Record<number, readonly [number, number]>> = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] };
const PIPS: Readonly<Record<number, readonly number[]>> = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };

const CUP = `<svg viewBox="0 0 100 100" width="100%" height="100%"><defs><linearGradient id="tavla-cup" x1="0" x2="1"><stop offset="0" stop-color="#7d3b16"/><stop offset=".3" stop-color="#d98a4e"/><stop offset=".55" stop-color="#b3622c"/><stop offset="1" stop-color="#5a270c"/></linearGradient></defs><ellipse cx="54" cy="90" rx="34" ry="8" fill="#0007"/><path d="M16 24Q20 80 30 88Q50 97 70 88Q80 80 84 24Z" fill="url(#tavla-cup)"/><path d="M20 46Q50 60 80 46L79 56Q50 70 21 56Z" fill="#f2c98a" opacity=".55"/><ellipse cx="50" cy="24" rx="34" ry="12" fill="#e7a366"/><ellipse cx="50" cy="25" rx="29" ry="9" fill="#2a1107"/><rect x="33" y="14" width="15" height="15" rx="3" fill="#fffaf0" transform="rotate(-14 40 21)"/><rect x="51" y="15" width="15" height="15" rx="3" fill="#f3ead6" transform="rotate(18 58 22)"/><g fill="#4a1a10"><circle cx="40" cy="21" r="2"/><circle cx="56" cy="19" r="1.7"/><circle cx="61" cy="25" r="1.7"/></g><path d="M16 25Q50 47 84 25L83.500 30Q50 52 16.500 30Z" fill="#d98a4e"/></svg>`;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
const box = (className: string, parent: HTMLElement): HTMLElement => {
  const el = document.createElement("div");
  el.className = className;
  parent.append(el);
  return el;
};
const sameStep = (a: Step | undefined, b: Step | undefined) => a?.from === b?.from && a?.die === b?.die;
const parseSteps = (value: GameEvent["value"]): Step[] =>
  typeof value !== "string"
    ? []
    : value.split(" ").map((part) => {
        const [from, die] = part.split("/").map(Number) as [number, number];
        return { from, die };
      });

/** jsdom'da `animate` yok: hareketsiz geçer. */
function animate(el: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions): Animation | null {
  return typeof el.animate === "function" ? el.animate(frames, options) : null;
}

export class Stage {
  private readonly board: HTMLElement;
  private readonly pieces: HTMLElement;
  private readonly fx: HTMLElement;
  private readonly onSettled: (event: number) => void;
  private look: StageLook;
  private stacks: Piece[][][] = [[], []];
  private dice: DieBox[] = [];
  private waiting: HTMLElement[] = [];
  private waitDice: DieBox[] = [];
  private cup: HTMLElement | null = null;
  private jobs: Job[] = [];
  private running = false;
  private dead = false;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private rattle: ReturnType<typeof setInterval> | null = null;
  private seen = -1;
  private key = "";
  private done: readonly Step[] = [];
  private can: ReadonlySet<number> = new Set();
  private held: Piece | null = null;
  /** Bırakılan pul: `play` onu yerine götürene kadar parmağın bıraktığı yerde bekler. */
  private dropped: Piece | null = null;
  private lifted: Piece | null = null;
  /** Parmakla atılan zarın çıkış yeri ve yönü (bir kez kullanılır). */
  private aim: { readonly from: Point; readonly dir: Point } | null = null;
  /** Sürüklenip bırakılan pul ara haneye uğramadan yerine oturur. */
  private direct = false;

  constructor(host: HTMLElement, look: StageLook, onSettled: (event: number) => void) {
    this.look = look;
    this.onSettled = onSettled;
    host.textContent = "";
    this.board = host.parentElement ?? host;
    this.pieces = box(m.pieces!, host);
    this.fx = box(m.fx!, host);
  }

  destroy(): void {
    this.dead = true;
    this.jobs = [];
    this.timers.forEach(clearTimeout);
    this.shake(false);
    this.pieces.remove();
    this.fx.remove();
  }

  setLook(look: StageLook): void {
    const moved = look.geo !== this.look.geo;
    const swapped = look.dice !== this.look.dice;
    this.look = look;
    if (moved) {
      this.jump(() => this.refresh());
      this.dice = this.dice.map((d) => {
        const next = this.makeDie(d.owner, d.value, d.slot, d.of, d.tilt, d.shift);
        next.el.toggleAttribute("data-used", d.el.hasAttribute("data-used"));
        d.el.remove();
        return next;
      });
    }
    if ((moved || swapped) && this.waiting.length > 0) {
      this.wait(false);
      this.wait(true);
    }
  }

  // ---- React'ten gelen durum ----

  update(input: StageInput): void {
    const last = input.events.at(-1)?.id ?? 0;
    // Yeni maç: olay sayacı baştan başlar.
    if (this.seen === -1 || last < this.seen) {
      this.first(input);
      this.seen = last;
      this.onSettled(last);
      return;
    }
    const fresh = input.events.filter((e) => e.id > this.seen);
    this.seen = last;
    let local = this.done;
    for (const e of fresh) {
      const owner: Owner = e.seat === input.me ? 0 : 1;
      if (e.type === "opening" || e.type === "winnerStarts") {
        local = [];
        this.add(() => this.clearDice());
        this.add(() => this.settle({ me: startSide(), op: startSide() }));
      }
      if (e.type === "roll" || e.type === "opening") {
        const [a, b] = String(e.value).split("-").map(Number) as [number, number];
        local = [];
        this.add(() => this.roll(owner, a, b));
      } else if (e.type === "move" || e.type === "hit") {
        const steps = parseSteps(e.value);
        // Kendi hamlem zaten masada; süre dolup yerime oynandıysa eksik kalan adımlar oynatılır.
        const shown = owner === 0 ? local.length : 0;
        if (local.slice(0, shown).every((s, i) => sameStep(s, steps[i]))) this.add(() => this.play(owner, steps.slice(shown), shown, false));
      } else if (e.type === "noMove" || e.type === "noMoveBar")
        this.add(() => {
          this.markUsed(null);
          return this.sleep(250);
        });
    }
    if (input.key !== this.key) {
      this.key = input.key;
      this.done = [];
    }
    const before = this.done;
    this.done = input.done;
    const { direct } = this;
    this.direct = false;
    if (input.done.length > before.length && before.every((s, i) => sameStep(s, input.done[i]))) this.add(() => this.play(0, input.done.slice(before.length), before.length, direct));
    this.add(() => {
      this.settle(input.side);
      if (input.rolled === 0) this.markUsed(input.done);
    });
    if (fresh.length > 0)
      this.add(() => {
        this.onSettled(last);
      });
  }

  /** Masaya dönünce: her şey yerinde, hareket yok. */
  private first(input: StageInput): void {
    this.jobs = [];
    this.key = input.key;
    this.done = input.done;
    for (const p of this.all()) p.el.remove();
    this.clearDice();
    for (const owner of [0, 1] as const) {
      const counts = owner === 0 ? input.side.me : input.side.op;
      this.stacks[owner] = counts.map((n, at) => Array.from({ length: n }, () => this.makePiece(owner, at)));
    }
    this.jump(() => this.refresh());
    const roll = input.events.findLast((e) => e.type === "roll" || e.type === "opening");
    const owner: Owner = input.rolled ?? (roll?.seat === input.me ? 0 : 1);
    if (input.rolled === null && (!roll || owner === 0)) return;
    const [a, b] = (input.rolled === null ? String(roll!.value).split("-").map(Number) : input.dice) as [number, number];
    this.setDice(owner, Math.max(a, b), Math.min(a, b));
    this.markUsed(input.rolled === null ? null : input.done);
  }

  private add(job: Job): void {
    this.jobs.push(job);
    if (!this.running) void this.run();
  }

  private async run(): Promise<void> {
    this.running = true;
    while (this.jobs.length > 0 && !this.dead) {
      const wait = this.jobs.shift()!();
      if (wait) await wait;
    }
    this.running = false;
  }

  private sleep(ms: number): void | Promise<void> {
    if (this.still) return;
    return new Promise((resolve) => this.later(ms, resolve));
  }

  private later(ms: number, then: () => void): void {
    const id = setTimeout(() => {
      this.timers.delete(id);
      if (!this.dead) then();
    }, ms * this.look.scale);
    this.timers.add(id);
  }

  private get still(): boolean {
    return this.look.scale === 0;
  }

  private knock(pitch: number, gain: number, dur?: number): void {
    if (this.look.sound) playKnock(pitch, gain, dur);
  }

  // ---- Pullar ----

  private *all(): Iterable<Piece> {
    for (const side of this.stacks) for (const stack of side) yield* stack;
  }

  private makePiece(owner: Owner, at: number): Piece {
    const el = box(m.piece!, this.pieces);
    el.dataset.owner = owner === 0 ? "me" : "op";
    const disc = box(m.disc!, el);
    return { el, disc, count: box(m.count!, disc), owner, at, pos: { x: 0, y: 0, w: 0, h: 0, edge: false }, busy: false };
  }

  private spotOf(p: Piece): Spot {
    const stack = this.stacks[p.owner]![p.at]!;
    return spot(this.look.geo, p.owner, p.at, stack.indexOf(p), stack.length);
  }

  private place(p: Piece, pos: Spot = this.spotOf(p)): void {
    p.pos = pos;
    p.el.style.width = `${pos.w}px`;
    p.el.style.height = `${pos.h}px`;
    p.el.style.transform = `translate(${pos.x - pos.w / 2}px, ${pos.y - pos.h / 2}px)`;
    p.el.toggleAttribute("data-edge", pos.edge);
  }

  /** Kaymadan yerleştirir (ilk açılış, ekran boyu değişti). */
  private jump(place: () => void): void {
    this.pieces.toggleAttribute("data-jump", true);
    place();
    void this.pieces.offsetWidth;
    this.pieces.toggleAttribute("data-jump", false);
  }

  /** Durağan pulları yerleştirir; değişen yığın yumuşakça açılır (CSS geçişi). */
  private refresh(): void {
    for (const side of this.stacks)
      for (const stack of side)
        stack.forEach((p, i) => {
          if (!p.busy) this.place(p);
          p.el.style.zIndex = String(p.busy ? 40 : i + 1);
          p.count.textContent = i === stack.length - 1 && stack.length > 5 && p.at !== OFF && !p.busy ? String(stack.length) : "";
          p.el.toggleAttribute("data-lift", p === this.lifted && p !== this.held);
          p.el.toggleAttribute("data-can", p.owner === 0 && i === stack.length - 1 && !p.busy && this.can.has(p.at));
        });
  }

  /** Pulları konuma eşitler (geri al, yeni oyun, bağlantı dönüşü): fazla olan yerden eksik olana kayar. */
  private settle(side: Side): void {
    for (const owner of [0, 1] as const) {
      const want = owner === 0 ? side.me : side.op;
      const stacks = this.stacks[owner]!;
      const extra: Piece[] = [];
      for (let at = BAR; at >= 0; at--) while (stacks[at]!.length > want[at]!) extra.push(stacks[at]!.pop()!);
      for (let at = BAR; at >= 0; at--)
        while (stacks[at]!.length < want[at]!) {
          const p = extra.shift() ?? this.makePiece(owner, at);
          p.at = at;
          stacks[at]!.push(p);
        }
      extra.forEach((p) => p.el.remove());
    }
    this.refresh();
  }

  /** Adımları oynatır. `direct`: sürüklenen pul, ara haneye uğramadan son yerine oturur. */
  private play(owner: Owner, steps: readonly Step[], already: number, direct: boolean): void | Promise<void> {
    if (steps.length === 0) return;
    if (direct) this.takeDropped(steps[0]!.from);
    if (!this.still) return this.playMoving(owner, steps, already, direct);
    for (const step of steps) {
      const piece = this.shift(owner, step)?.piece;
      if (piece) piece.busy = false;
    }
    this.useDice(owner, steps, already);
    this.knock(380, 1);
    this.refresh();
  }

  /** Oynanan, yığının en üstündeki değil bırakılan puldur: bu arada geri alınan bir pul üstüne dönmüş olabilir. */
  private takeDropped(from: number): void {
    const p = this.dropped;
    this.dropped = null;
    if (!p) return;
    const stack = this.stacks[0]![from]!;
    const i = stack.indexOf(p);
    if (i >= 0) stack.push(...stack.splice(i, 1));
    else p.busy = false;
  }

  /** Bir adımı yığınlara işler; giden ve kırılan pul. */
  private shift(owner: Owner, { from, die }: Step): { piece: Piece; hit: Piece | null } | null {
    const piece = this.stacks[owner]![from]?.pop();
    if (!piece) return null;
    const to = Math.max(OFF, from - die);
    piece.at = to;
    this.stacks[owner]![to]!.push(piece);
    const foes = to === OFF ? [] : this.stacks[1 - owner]![25 - to]!;
    if (foes.length !== 1) return { piece, hit: null };
    const hit = foes.pop()!;
    hit.at = BAR;
    this.stacks[1 - owner]![BAR]!.push(hit);
    return { piece, hit };
  }

  private async playMoving(owner: Owner, steps: readonly Step[], already: number, direct: boolean): Promise<void> {
    if (direct) {
      const moves = steps.map((step) => this.shift(owner, step)).filter((x) => x !== null);
      this.useDice(owner, steps, already);
      const hits = moves.flatMap((x) => (x.hit ? [x.hit] : []));
      const flights = moves[0] ? [this.fly(moves[0].piece)] : [];
      if (hits.length > 0) flights.push(this.breakAll(hits, 20));
      await Promise.all(flights);
      return;
    }
    for (const [i, step] of steps.entries()) {
      const moved = this.shift(owner, step);
      if (!moved) continue;
      this.useDice(owner, [step], already + i);
      await Promise.all([this.fly(moved.piece), ...(moved.hit ? [this.breakAll([moved.hit], 72)] : [])]);
      if (this.dead) return;
      if (owner === 1) await this.sleep(50);
    }
  }

  /** Pul şu an durduğu yerden yığındaki yerine gider. */
  private async fly(p: Piece, air = this.look.air): Promise<void> {
    const a = p.pos;
    p.busy = true;
    p.el.style.transition = "none";
    this.refresh();
    const b = this.spotOf(p);
    const base = Math.min(200, 88 + Math.hypot(b.x - a.x, b.y - a.y) * 0.3);
    const duration = base * this.look.scale;
    this.place(p, b);
    const { geo } = this.look;
    const bow = air ? clamp((geo.h / 2 - (a.y + b.y) / 2) * 0.4, -46, 46) : 0;
    const frames = Array.from({ length: 11 }, (_, i) => {
      const t = i / 10;
      return { transform: `translate(${a.x + (b.x - a.x) * t - b.w / 2}px, ${a.y + (b.y - a.y) * t + bow * 4 * t * (1 - t) - b.h / 2}px)` };
    });
    animate(p.el, frames, { duration, easing: "cubic-bezier(.45,.05,.35,1)" });
    if (air) animate(p.disc, [{ transform: "scale(1)" }, { transform: "scale(1.34)", boxShadow: "0 16px 18px #0009", offset: 0.45 }, { transform: "scale(1)" }], { duration, easing: "ease-in-out" });
    await this.sleep(base);
    if (this.dead) return;
    if (air) animate(p.disc, [{ transform: "scale(1.07, 0.93)" }, { transform: "scale(1)" }], { duration: 50 * this.look.scale });
    this.knock(p.at === OFF ? 900 : 380, 1);
    p.busy = false;
    p.el.style.transition = "";
    this.refresh();
  }

  /** Kırılan pullar: tok ses, kıvılcım, ortaya uçuş. */
  private async breakAll(hits: readonly Piece[], delay: number): Promise<void> {
    for (const p of hits) p.busy = true;
    await this.sleep(delay);
    if (this.dead) return;
    this.knock(180, 2, 0.12);
    hits.forEach((p) => this.burst(p.pos));
    animate(this.board, [0, -4, 4, -3, 2, 0].map((x) => ({ transform: `translate(${x}px, ${x / 2}px)` })), { duration: 90 * this.look.scale });
    await Promise.all(hits.map((p) => this.fly(p, true)));
  }

  private burst({ x, y }: Point): void {
    for (let i = 0; i < 12; i++) {
      const el = box(m.spark!, this.fx);
      const angle = rand(0, Math.PI * 2);
      const far = rand(20, 52);
      const at = (px: number, py: number) => `translate(${px}px, ${py}px)`;
      animate(el, [{ transform: at(x, y), opacity: 1 }, { transform: `${at(x + Math.cos(angle) * far, y + Math.sin(angle) * far)} scale(0.2)`, opacity: 0 }], { duration: 180 * this.look.scale, easing: "ease-out", fill: "forwards" });
      this.later(180, () => el.remove());
    }
  }

  /** Oynanabilir haneler parlar, seçili pul biraz kalkar. */
  mark(can: ReadonlySet<number>, at: number | null): void {
    this.can = can;
    this.lifted = at === null ? null : (this.stacks[0]![at]?.at(-1) ?? null);
    this.refresh();
  }

  // ---- Sürükleme ----

  grab(at: number): boolean {
    const p = this.stacks[0]![at]?.at(-1);
    if (!p || p.busy) return false;
    this.held = p;
    p.busy = true;
    p.el.style.transition = "none";
    p.el.style.zIndex = "50";
    p.el.toggleAttribute("data-held", true);
    p.el.toggleAttribute("data-lift", false);
    return true;
  }

  drag(x: number, y: number): void {
    const { disc } = this.look.geo;
    if (this.held) this.place(this.held, { x, y, w: disc, h: disc, edge: false });
  }

  /** `played`: pul bırakıldığı yerden gideceği yere oturur; değilse çıktığı yere döner. */
  drop(played: boolean): void {
    const p = this.held;
    if (!p) return;
    this.held = null;
    this.direct = played;
    p.el.toggleAttribute("data-held", false);
    p.el.style.transition = "";
    this.dropped = played ? p : null;
    if (played) return;
    p.busy = false;
    this.refresh();
  }

  // ---- Zarlar ----

  private makeDie(owner: Owner, value: number, slot: number, of: number, tilt: number, shift = 0): DieBox {
    const size = this.look.geo.die;
    const el = box(m.die!, this.fx);
    const shade = box(m.shade!, el);
    shade.style.transform = `translateZ(${-size / 2}px)`;
    const lift = box(m.lift!, el);
    const cube = box(m.cube!, lift);
    for (const [v, turn] of Object.entries(FACES)) {
      // İçteki dolu küp, yuvarlak köşelerin arasından arka yüzler görünmesin diye.
      box(m.core!, cube).style.transform = `${turn} translateZ(${size * 0.45}px)`;
      const face = box(m.face!, cube);
      face.style.transform = `${turn} translateZ(${size / 2}px)`;
      for (const p of PIPS[Number(v)]!) box(m.pip!, face).style.gridArea = `${Math.ceil(p / 3)} / ${((p - 1) % 3) + 1}`;
    }
    const die: DieBox = { el, lift, cube, value, tilt, owner, slot, of, shift };
    cube.style.transform = this.rest(value, tilt);
    this.placeDie(die);
    return die;
  }

  private rest(value: number, tilt: number): string {
    const [x, y] = TURNS[value]!;
    return `rotateX(13deg) rotateY(-9deg) rotateZ(${tilt}deg) rotateX(${x}deg) rotateY(${y}deg)`;
  }

  private restPoint(d: DieBox): Point {
    const at = diceSpot(this.look.geo, d.owner, d.slot, d.of);
    return { x: at.x, y: at.y + d.shift };
  }

  private placeDie(d: DieBox): void {
    const size = this.look.geo.die;
    const at = this.restPoint(d);
    d.el.style.width = d.el.style.height = `${size}px`;
    d.el.style.transform = `translate(${at.x - size / 2}px, ${at.y - size / 2}px)`;
  }

  private clearDice(): void {
    this.dice.forEach((d) => d.el.remove());
    this.dice = [];
  }

  private setDice(owner: Owner, a: number, b: number): void {
    const values = a === b ? [a, a, a, a] : [a, b];
    this.dice = values.map((v, i) => this.makeDie(owner, v, i, values.length, rand(-20, 20), rand(-4, 4)));
  }

  /** Büyük zar solda durur: tek dokunuşta önce o oynanır. */
  private roll(owner: Owner, one: number, two: number): void | Promise<void> {
    this.wait(false);
    const [a, b] = [Math.max(one, two), Math.min(one, two)];
    if (!this.still) return this.rollMoving(owner, a, b);
    this.aim = null;
    this.clearDice();
    this.setDice(owner, a, b);
    this.knock(1600, 1.2, 0.05);
  }

  private async rollMoving(owner: Owner, a: number, b: number): Promise<void> {
    const { geo, dice: mode, scale } = this.look;
    this.clearDice();
    const aim = owner === 0 ? this.aim : null;
    this.aim = null;
    const quick = mode === "quick";
    const double = a === b;
    const of = double ? 4 : 2;
    const start = aim?.from ?? (owner === 0 ? { x: geo.w * 0.78, y: geo.h + 30 } : { x: geo.w * 0.22, y: -30 });
    const half = geo.die / 2;
    const at = (p: Point) => ({ transform: `translate(${p.x - half}px, ${p.y - half}px)` });
    let longest = 0;
    this.dice = [a, b].map((value, i) => {
      const d = this.makeDie(owner, value, double ? i + 1 : i, of, rand(-24, 24), rand(-6, 6));
      const base = quick ? 145 : 400 + i * 50;
      longest = Math.max(longest, base);
      const duration = base * scale;
      const spin = i ? 1 : -1;
      const laps = quick ? 1 : 3;
      const [x, y] = TURNS[value]!;
      animate(
        d.cube,
        [{ transform: `rotateX(13deg) rotateY(-9deg) rotateZ(${d.tilt + spin * 200}deg) rotateX(${x + 360 * laps}deg) rotateY(${y - spin * 360 * (laps - 1)}deg)` }, { transform: this.rest(value, d.tilt) }],
        { duration, easing: "cubic-bezier(.15,.65,.3,1)" },
      );
      if (quick) {
        animate(d.lift, [{ transform: "scale(1)" }, { transform: "scale(1.5)" }, { transform: "scale(1)" }], { duration });
        this.later(base, () => this.knock(rand(1300, 2000), 1, 0.05));
        return d;
      }
      // Yol: el, tahtaya ilk çarpış, kenar, durduğu yer.
      const end = this.restPoint(d);
      const from = { x: start.x + spin * 16, y: start.y + spin * 8 };
      const dir = aim?.dir ?? { x: end.x - from.x + rand(-50, 50), y: (owner === 0 ? -1 : 1) * geo.h * 0.6 };
      const reach = (geo.field * 0.75) / (Math.hypot(dir.x, dir.y) || 1);
      const wall = {
        x: clamp(from.x + dir.x * reach + spin * 14, geo.frame + half, geo.w - geo.frame - half),
        y: clamp(from.y + dir.y * reach, geo.top + half, geo.top + geo.field - half),
      };
      const bounce = { x: from.x + (wall.x - from.x) * 0.55, y: from.y + (wall.y - from.y) * 0.55 };
      animate(d.el, [{ ...at(from), offset: 0 }, { ...at(bounce), offset: 0.26 }, { ...at(wall), offset: 0.48, easing: "ease-out" }, { ...at(end), offset: 1 }], { duration });
      const heights = [[1.9, 0], [1, 0.26], [1.38, 0.38], [1, 0.5], [1.15, 0.62], [1, 0.74], [1, 1]] as const;
      animate(d.lift, heights.map(([size, offset]) => ({ transform: `scale(${size})`, offset })), { duration });
      for (const [when, gain] of [[0.26, 1.5], [0.48, 1.25], [0.74, 0.65]] as const) this.later(base * when, () => this.knock(rand(1300, 2100), gain, 0.05));
      return d;
    });
    await this.sleep(longest);
    if (this.dead) return;
    if (double) {
      // Çift: iki zar daha belirir, dört kez oynanacağı görülür.
      for (const slot of [0, 3]) {
        const d = this.makeDie(owner, a, slot, of, rand(-14, 14));
        this.dice.push(d);
        animate(d.lift, [{ transform: "scale(0.2)" }, { transform: "scale(1.2)" }, { transform: "scale(1)" }], { duration: 100 * scale });
      }
      this.dice.sort((p, q) => p.slot - q.slot);
    }
    const name = this.look.nameOf(a, b);
    if (name !== null) this.call(name);
    // Rakibin zarı okunsun, sonra pulları yürüsün.
    if (owner === 1) await this.sleep(90);
  }

  private call(text: string): void {
    const { geo } = this.look;
    const el = box(m.call!, this.fx);
    el.textContent = text;
    el.style.top = `${geo.top + geo.field / 2 - geo.die * 1.75}px`;
    animate(el, [{ opacity: 0, transform: "scale(0.6)" }, { opacity: 1, transform: "scale(1.08)", offset: 0.14 }, { opacity: 1, transform: "scale(1)", offset: 0.75 }, { opacity: 0, transform: "translateY(-10px)" }], { duration: 510 * this.look.scale, fill: "forwards" });
    this.later(510, () => el.remove());
  }

  /** Oynanan zarlar soluklaşır; null: hepsi. */
  private markUsed(steps: readonly Step[] | null): void {
    const left = steps?.map((s) => s.die) ?? null;
    for (const d of this.dice) {
      const i = left === null ? 0 : left.indexOf(d.value);
      if (left !== null && i >= 0) left.splice(i, 1);
      d.el.toggleAttribute("data-used", i >= 0);
    }
  }

  private useDice(owner: Owner, steps: readonly Step[], already: number): void {
    // `already` 0 ise tur yeni başladı: soluk kalan zar yok.
    if (already === 0) this.dice.forEach((d) => d.el.toggleAttribute("data-used", false));
    for (const step of steps) this.dice.find((d) => d.owner === owner && d.value === step.die && !d.el.hasAttribute("data-used"))?.el.toggleAttribute("data-used", true);
  }

  /** Küçük zar öne: iki zar yer değiştirir (tek dokunuşta soldaki önce oynanır). */
  order(first: number | null): void {
    if (this.dice.length !== 2 || first === null) return;
    for (const d of this.dice) d.slot = d.value === first ? 0 : 1;
    this.dice.forEach((d) => this.placeDie(d));
  }

  /** Sıra bende: zarlar (ya da fincan) tahtada atılmayı bekler. */
  wait(on: boolean): void {
    if (!on) {
      this.shake(false);
      this.waiting.forEach((el) => el.remove());
      this.waiting = [];
      this.waitDice = [];
      this.cup = null;
      return;
    }
    if (this.waiting.length > 0) return;
    if (this.dice.some((d) => d.owner === 0)) this.clearDice();
    const { geo, dice } = this.look;
    if (dice === "cup") {
      const size = geo.die * 2.3;
      const at = diceSpot(geo, 0, 0, 1);
      this.cup = box(m.cup!, this.fx);
      this.cup.innerHTML = CUP;
      Object.assign(this.cup.style, { width: `${size}px`, height: `${size}px`, left: `${at.x - size / 2}px`, top: `${at.y - size / 2}px` });
      this.waiting = [this.cup];
      return;
    }
    this.waitDice = [this.makeDie(0, 6, 0, 2, -9), this.makeDie(0, 5, 1, 2, 11)];
    this.waitDice.forEach((d) => d.el.toggleAttribute("data-wait", true));
    this.waiting = this.waitDice.map((d) => d.el);
  }

  /** Fincan basılı tutuluyor: sallanır, zarlar şıkırdar. */
  shake(on: boolean): void {
    if (this.rattle !== null) clearInterval(this.rattle);
    this.rattle = null;
    this.cup?.toggleAttribute("data-shake", on && !this.still);
    if (on) this.rattle = setInterval(() => this.knock(rand(1200, 2300), 0.7, 0.04), 75);
  }

  /** Parmağın bıraktığı yer ve yön; zar sonucu gelince o yöne atılır. */
  throwFrom(from: Point, dir: Point): void {
    this.aim = { from, dir };
  }
}
