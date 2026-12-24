/**
 * Kelime Yarışı motoru (docs/kurallar/kelimeyarisi.md): herkese aynı karışık harfler, kelimeyi önce bulan çok puan
 * alır. Gerçek zamanlıdır: süreyi masa sahibi `live.advance` ile verir.
 */
import { IllegalMove, clone, emit, nextLuck, randomInt, shuffled, type GameEvent, type GameModule, type Phase, type RoundNote, type RoundResult } from "../core.js";
import { botTime, decideKelimeYarisi } from "./ai.js";
import { PUZZLES, answersFor } from "./bank.js";
import {
  KELIMEYARISI_FIELDS,
  YARIS_AFTER_FIRST,
  YARIS_HINTS,
  YARIS_MAX_PLAYERS,
  YARIS_REVEAL,
  lettersKey,
  pointsFor,
  parseKelimeYarisiMove,
  type KelimeYarisiMove,
  type KelimeYarisiRules,
  type KelimeYarisiView,
} from "./view.js";

export interface KelimeYarisiState {
  readonly rules: KelimeYarisiRules;
  readonly players: number;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  /** Sorulacak kelimelerin `PUZZLES`teki sırası. */
  order: number[];
  question: number;
  stage: "solve" | "reveal";
  clock: number;
  limit: number;
  letters: string;
  found: ({ ms: number; word: string } | null)[];
  gaveUp: boolean[];
  wrong: ({ word: string; n: number } | null)[];
  ready: boolean[];
  gained: number[];
  times: number[];
  /** Botların bu kelimedeki şansı: [hız, bulamama]. */
  luck: [number, number][];
  /** En hızlı bulunan kelime. */
  fastest: { seat: number; ms: number } | null;
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

/** Sıradaki kelimenin uzunluğu. */
function lengthAt(rules: KelimeYarisiRules, i: number): readonly number[] {
  if (rules.length === "short") return [4, 5];
  if (rules.length === "long") return [7, 8, 9];
  const part = i / Math.max(1, rules.words - 1);
  return part < 0.2 ? [4] : part < 0.5 ? [5] : part < 0.75 ? [6] : part < 0.95 ? [7] : [8, 9];
}

function ask(state: KelimeYarisiState): void {
  const answers = PUZZLES[state.order[state.question]!]!;
  const word = answers[0]!;
  let letters = word;
  // Karışık hâli kelimenin kendisi (ya da başka bir cevap) olmasın.
  for (let i = 0; i < 20 && answers.includes(letters); i++) letters = shuffled(state, [...word]).join("");
  state.letters = letters;
  state.stage = "solve";
  state.clock = 0;
  state.limit = state.rules.time * 1000;
  const none = <T>(value: T): T[] => Array.from({ length: state.players }, () => value);
  state.found = none(null);
  state.gaveUp = none(false);
  state.wrong = none(null);
  state.ready = none(false);
  state.gained = none(0);
  state.luck = none(0).map(() => [nextLuck(state), nextLuck(state)]);
  emit(state, "ask", -1, state.question + 1);
}

/** Bundan kalabalıkta "buldu" olayı yalnız bulana ve ilk bulan için herkese gider. */
const QUIET_FROM = 9;

/**
 * Sorulacak kelimeler. Yakında sorulanlar (`recent`) atlanır; o uzunlukta yeterince yeni kelime kalmadıysa
 * listenin başındakilerden (en eski) yeniden kullanılır.
 */
function pickOrder(state: KelimeYarisiState, recent: readonly string[]): void {
  const age = new Map(recent.map((k, i) => [k, i]));
  const ageOf = PUZZLES.map((p) => age.get(lettersKey(p[0]!)));
  for (let i = 0; i < state.rules.words; i++) {
    const lengths = lengthAt(state.rules, i);
    const pool = PUZZLES.flatMap((p, k) => (lengths.includes(p[0]!.length) && !state.order.includes(k) ? [k] : []));
    const fresh = pool.filter((k) => ageOf[k] === undefined);
    state.order.push(fresh.length > 0 ? fresh[randomInt(state, fresh.length)]! : pool.reduce((a, b) => (ageOf[b]! < ageOf[a]! ? b : a)));
  }
}

function create(rules: KelimeYarisiRules, players: number, seed: number, recent: readonly string[] = []): KelimeYarisiState {
  const zero = () => Array.from({ length: players }, () => 0);
  const state: KelimeYarisiState = {
    rules, players, rng: seed >>> 0, phase: "play", round: 0, scores: zero(), order: [], question: 0, stage: "solve", clock: 0, limit: 0, letters: "", found: [], gaveUp: [], wrong: [], ready: [], gained: [], times: zero(), luck: [], fastest: null, result: null, winners: null, events: [], eventId: 0,
  };
  randomInt(state, 2);
  pickOrder(state, recent);
  ask(state);
  return state;
}

/** Kelime kapanır: sıralamaya göre puan, cevap görünür. */
function reveal(state: KelimeYarisiState): void {
  const order = state.found.flatMap((f, seat) => (f ? [{ seat, ms: f.ms }] : [])).sort((a, b) => a.ms - b.ms);
  order.forEach(({ seat, ms }) => {
    // Aynı anda bulanlar aynı puanı alır.
    const rank = order.filter((o) => o.ms < ms).length;
    state.gained[seat] = pointsFor(rank);
  });
  state.gained.forEach((g, seat) => (state.scores[seat]! += g));
  state.found.forEach((f, seat) => (state.times[seat]! += f ? f.ms : state.rules.time * 1000));
  const first = order[0];
  if (first && (state.fastest === null || first.ms < state.fastest.ms)) state.fastest = first;
  state.stage = "reveal";
  state.clock = 0;
  state.limit = YARIS_REVEAL;
  emit(state, "reveal", first ? first.seat : -1, PUZZLES[state.order[state.question]!]![0]!);
}

function proceed(state: KelimeYarisiState): void {
  if (state.question + 1 < state.rules.words) {
    state.question++;
    ask(state);
    return;
  }
  // Puan eşitse toplam süresi kısa olan kazanır.
  const top = Math.max(...state.scores);
  const best = Math.min(...state.times.filter((_, seat) => state.scores[seat] === top));
  state.winners = state.scores.flatMap((s, seat) => (s === top && state.times[seat] === best ? [seat] : []));
  const notes: RoundNote[] = [];
  if (state.scores.filter((s) => s === top).length > 1 && state.winners.length === 1) notes.push({ code: "faster", seat: state.winners[0]! });
  if (state.fastest) notes.push({ code: "fastest", seat: state.fastest.seat, n: Math.round(state.fastest.ms / 100) / 10 });
  state.result = { deltas: [...state.scores], winner: state.winners.length === 1 ? state.winners[0]! : null, notes };
  state.phase = "over";
  emit(state, "finish", state.winners[0]!);
}

const waiting = (state: KelimeYarisiState): number[] =>
  state.phase !== "play" ? [] : state.found.flatMap((f, seat) => ((state.stage === "solve" ? f === null && !state.gaveUp[seat] : !state.ready[seat]) ? [seat] : []));

function apply(input: KelimeYarisiState, seat: number, move: KelimeYarisiMove): KelimeYarisiState {
  if (!waiting(input).includes(seat)) throw new IllegalMove("turn");
  const state = clone(input);
  if (state.stage === "reveal") {
    if (move.type !== "ready") throw new IllegalMove("move");
    state.ready[seat] = true;
    if (waiting(state).length === 0) proceed(state);
    return state;
  }
  if (move.type === "ready") throw new IllegalMove("move");
  if (move.type === "giveUp") {
    state.gaveUp[seat] = true;
    emit(state, "giveUp", seat);
  } else if (answersFor(state.letters).includes(move.word)) {
    const first = state.found.every((f) => f === null);
    state.found[seat] = { ms: state.clock, word: move.word };
    if (first) state.limit = Math.min(state.limit, state.clock + YARIS_AFTER_FIRST);
    emit(state, first ? "foundFirst" : "found", seat, Math.round(state.clock / 100) / 10);
  } else {
    // Yanlış deneme yalnız deneyene görünür; ceza yok.
    state.wrong[seat] = { word: move.word, n: (state.wrong[seat]?.n ?? 0) + 1 };
    return state;
  }
  if (waiting(state).length === 0) reveal(state);
  return state;
}

const hintTimes = (state: KelimeYarisiState): number[] => YARIS_HINTS.map((part) => part * state.rules.time * 1000);

function hintFor(state: KelimeYarisiState): (string | null)[] {
  const word = [...PUZZLES[state.order[state.question]!]![0]!];
  const [first, last] = hintTimes(state) as [number, number];
  return word.map((ch, i) => (state.stage === "solve" && ((i === 0 && state.clock >= first) || (i === word.length - 1 && state.clock >= last)) ? ch : null));
}

function viewFor(state: KelimeYarisiState, seat: number): KelimeYarisiView {
  const open = state.stage === "reveal";
  return {
    me: seat,
    players: state.players,
    phase: state.phase,
    turn: null,
    round: state.round,
    scores: state.scores,
    rules: state.rules,
    events: state.players < QUIET_FROM ? state.events : state.events.filter((e) => e.seat === seat || (e.type !== "found" && e.type !== "giveUp")),
    result: state.result,
    winners: state.winners,
    stage: state.stage,
    question: state.question,
    letters: state.letters,
    clock: state.clock,
    limit: state.limit,
    hint: hintFor(state),
    found: state.found.map((f) => f?.ms ?? null),
    word: state.found[seat]?.word ?? null,
    passed: state.gaveUp.flatMap((g, s) => (g ? [s] : [])),
    wrong: state.wrong[seat]!,
    answers: open ? PUZZLES[state.order[state.question]!]! : null,
    gained: open ? state.gained : null,
    times: state.times,
  };
}

export const kelimeYarisiGame: GameModule<KelimeYarisiState, KelimeYarisiView, KelimeYarisiMove, KelimeYarisiRules> = {
  id: "kelimeYarisi",
  seats: [2, 3, 4],
  fields: KELIMEYARISI_FIELDS,
  create,
  acting: waiting,
  apply,
  next() {
    throw new IllegalMove("phase");
  },
  phase: (state) => state.phase,
  viewFor,
  question: (view) => lettersKey(view.letters),
  open: { max: YARIS_MAX_PLAYERS, sitOut: (state) => ({ type: state.stage === "solve" ? "giveUp" : "ready" }) },
  parseMove: parseKelimeYarisiMove,
  live: {
    stage: (state) => `${state.question}-${state.stage}-${state.phase}`,
    advance(input, ms) {
      if (input.phase !== "play" || ms <= 0) return input;
      const state = clone(input);
      state.clock += ms;
      if (state.clock < state.limit) return state;
      if (state.stage === "solve") {
        state.clock = state.limit;
        reveal(state);
      } else proceed(state);
      return state;
    },
    wakeIn(state) {
      if (state.phase !== "play") return null;
      const marks = [state.limit, ...(state.stage === "solve" ? hintTimes(state) : [])].filter((t) => t > state.clock);
      return Math.max(0, Math.min(...marks) - state.clock);
    },
    botIn(state, seat, level) {
      if (state.phase !== "play") return null;
      if (state.stage === "reveal") return Math.max(0, 1200 - state.clock);
      const [luck, miss] = state.luck[seat]!;
      const at = botTime(level, state.letters.length, luck, miss);
      return at === null || at >= state.limit ? null : Math.max(0, at - state.clock);
    },
  },
  decide: decideKelimeYarisi,
};
