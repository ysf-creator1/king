/**
 * Kelime yarışlarının ortak motoru (docs/kurallar/kelimeyarisi.md): herkese aynı karışık harfler, kelimeyi önce bulan
 * çok puan alır. Gerçek zamanlıdır: süreyi masa sahibi `live.advance` ile verir. Kelime Yarışı ve Word Race yalnız
 * sorularıyla (`RaceBank`) ayrılır.
 */
import { IllegalMove, clone, emit, multiPicked, nextLuck, randomInt, shuffled, type GameEvent, type GameModule, type Phase, type RoundNote, type RoundResult, type RuleField } from "../core.js";
import { botTime, decideRace } from "./ai.js";
import {
  YARIS_AFTER_FIRST,
  YARIS_CATEGORY_AT,
  YARIS_HINT_EVERY,
  YARIS_KEEP_CLOSED,
  YARIS_MAX_PLAYERS,
  YARIS_REVEAL,
  extraTime,
  lettersKey,
  lettersOpen,
  parseRaceMove,
  pointsFor,
  type KelimeYarisiMove,
  type KelimeYarisiRules,
  type KelimeYarisiView,
  type Puzzle,
} from "./view.js";

/** Bir yarışın soruları ve onlara bağlı ayarları. */
export interface RaceBank {
  readonly id: string;
  readonly fields: readonly RuleField<KelimeYarisiRules>[];
  /** Kelimelerin yazıldığı harfler. */
  readonly alphabet: string;
  /** Sorular; büyük liste ilk oyunda açılsın diye işlev. */
  puzzles(): readonly Puzzle[];
  answersFor(letters: string): readonly string[];
  /** "Hepsi" seçilince eşit pay alan kategoriler. */
  readonly categories: readonly string[];
  /** Konu söylemeyen kategoriler: ipucunda bunun yerine kelimenin kendi etiketi yazar. */
  readonly vague: readonly string[];
  /** İkili sözlerin kategorisi: ikili kelime payına bakılmaz. */
  readonly phrases: string;
  readonly levels: readonly string[];
  /** Karışık seviyede her seviyenin bittiği yer (oyunun oranı); sonuncusu 1'in üstünde. */
  readonly climb: readonly number[];
}

export interface KelimeYarisiState {
  readonly rules: KelimeYarisiRules;
  readonly players: number;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  /** Sorulacak kelimelerin `PUZZLES`teki sırası. */
  order: number[];
  /** Her kelimenin ipucunda yazan kategorisi. */
  labels: string[];
  question: number;
  stage: "solve" | "reveal";
  clock: number;
  limit: number;
  letters: string;
  /** İpucunda sırayla açılacak yerler. */
  hints: number[];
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

/**
 * İpucunun sırası: önce ilk harf(ler), sonra son harf(ler), ardından ortadakiler karışık. En az iki harf hep kapalı
 * kalır: kelimeyi oyuncu bulsun.
 */
function hintOrder(state: { rng: number }, length: number, gap: number): number[] {
  const ends = gap > 0 ? [0, gap, length - 1, gap - 1] : [0, length - 1];
  const inner = Array.from({ length }, (_, i) => i).filter((i) => !ends.includes(i));
  return [...new Set([...ends, ...shuffled(state, inner)])].slice(0, Math.max(0, length - YARIS_KEEP_CLOSED));
}

export function createRace(bank: RaceBank): GameModule<KelimeYarisiState, KelimeYarisiView, KelimeYarisiMove, KelimeYarisiRules> {
  const ALL_LEVELS = bank.levels.map((_, i) => i);
  /** Seçilen seviyeler, kolaydan zora. */
  const levelsOf = (rules: KelimeYarisiRules): readonly number[] => {
    const picked = multiPicked(rules.level);
    return picked.length === 0 ? ALL_LEVELS : ALL_LEVELS.filter((i) => picked.includes(bank.levels[i]!));
  };

  /** `i`. kelimenin seviyesi: oyun kolay başlar, giderek zorlaşır. */
  function levelAt(rules: KelimeYarisiRules, levels: readonly number[], i: number): number {
    if (multiPicked(rules.level).length > 0) return levels[Math.floor((i * levels.length) / rules.words)]!;
    const part = i / Math.max(1, rules.words - 1);
    return bank.climb.findIndex((end) => part < end);
  }

  /** Bu kelimenin tam süresi, ms: uzun kelimede daha çok. */
  const fullTime = (state: KelimeYarisiState): number => state.rules.time * 1000 + extraTime(state.letters.length);

  const current = (state: KelimeYarisiState): Puzzle => bank.puzzles()[state.order[state.question]!]!;

  function ask(state: KelimeYarisiState): void {
    const { answers, gap } = current(state);
    const word = answers[0]!;
    let letters = word;
    // Karışık hâli kelimenin kendisi (ya da başka bir cevap) olmasın.
    for (let i = 0; i < 20 && answers.includes(letters); i++) letters = shuffled(state, [...word]).join("");
    state.letters = letters;
    state.hints = hintOrder(state, word.length, gap);
    state.stage = "solve";
    state.clock = 0;
    state.limit = fullTime(state);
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

  /** İkili kelimelerin payı ("Deyimler" kategorisi dışında): 10 kelimede 1–2. */
  const PHRASE_SHARE = 0.15;

  /**
   * Sorulacak kelimeler: seçilen kategorilere eşit pay, seviye kolaydan zora. Yakında sorulanlar (`recent`) atlanır;
   * önce aynı kategorinin seçilen öbür seviyelerine, sonra seçilen öbür kategorilere bakılır. Hiç yeni kelime
   * kalmadıysa en eski sorulan, seçilenlerde o kadar kelime yoksa seçilmeyen seviyeler kullanılır.
   */
  function pickOrder(state: KelimeYarisiState, recent: readonly string[]): void {
    const PUZZLES = bank.puzzles();
    const { rules } = state;
    const age = new Map(recent.map((k, i) => [k, i]));
    const keys = PUZZLES.map((p) => lettersKey(p.answers[0]!));
    const ageOf = keys.map((k) => age.get(k));
    /** Bu oyunda sorulan harfler: aynı harflerden iki kelime (who / how) bir oyunda sorulmaz. */
    const asked = new Set<string>();
    const isFresh = (j: number): boolean => ageOf[j] === undefined && !asked.has(keys[j]!);
    const picked = multiPicked(rules.categories);
    const categories = picked.length > 0 ? picked : bank.categories;
    const levels = levelsOf(rules);
    const deck: string[] = [];
    while (deck.length < rules.words) deck.push(...shuffled(state, categories));
    const targets = Array.from({ length: rules.words }, (_, i) => levelAt(rules, levels, i));
    const phraseAt = new Set(shuffled(state, targets.flatMap((level, i) => (level > 0 ? [i] : []))).slice(0, Math.round(rules.words * PHRASE_SHARE)));

    const used = new Set<number>();
    const chosenWords: { k: number; label: string }[] = [];
    const search = (fit: (p: Puzzle) => boolean): number[] => PUZZLES.flatMap((p, k) => (!used.has(k) && fit(p) ? [k] : []));
    targets.forEach((target, i) => {
      const category = deck[i]!;
      const near = [...levels].sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b);
      const rest = ALL_LEVELS.filter((l) => !levels.includes(l)).sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b);
      const mine = (p: Puzzle) => p.categories.includes(category);
      const chosen = (p: Puzzle) => p.categories.some((c) => categories.includes(c));
      const kind = (p: Puzzle) => category === bank.phrases || p.gap > 0 === phraseAt.has(i);
      const tiers: ((p: Puzzle) => boolean)[] = [
        ...near.slice(0, 1).map((l) => (p: Puzzle) => p.level === l && mine(p) && kind(p)),
        // Kategori seçilmediyse: o seviyeden kelimesi olmayan kategorinin (zamirler gibi) sırası başka kategoriye geçer.
        ...(picked.length === 0 ? near.slice(0, 1).flatMap((l) => [(p: Puzzle) => p.level === l && mine(p), (p: Puzzle) => p.level === l && kind(p)]) : []),
        ...near.map((l) => (p: Puzzle) => p.level === l && mine(p) && kind(p)),
        ...near.map((l) => (p: Puzzle) => p.level === l && mine(p)),
        (p) => levels.includes(p.level) && chosen(p),
      ];
      const fallback: ((p: Puzzle) => boolean)[] = [(p) => levels.includes(p.level) && mine(p), (p) => levels.includes(p.level) && chosen(p), ...rest.map((l) => (p: Puzzle) => p.level === l && chosen(p)), () => true];
      let k = -1;
      for (const tier of tiers) {
        const fresh = search(tier).filter(isFresh);
        if (fresh.length === 0) continue;
        k = fresh[randomInt(state, fresh.length)]!;
        break;
      }
      for (let t = 0; k < 0; t++) {
        const pool = search(fallback[t]!);
        const fresh = pool.filter(isFresh);
        if (fresh.length > 0) k = fresh[randomInt(state, fresh.length)]!;
        else if (pool.length > 0) k = pool.reduce((a, b) => ((ageOf[b] ?? Infinity) < (ageOf[a] ?? Infinity) ? b : a));
      }
      used.add(k);
      asked.add(keys[k]!);
      const label = PUZZLES[k]!.categories.includes(category) && !bank.vague.includes(category) ? category : PUZZLES[k]!.label;
      chosenWords.push({ k, label });
    });
    // Kategoride o seviyeden kelime yoksa komşusu seçilmiştir: oyun yine kolaydan zora gitsin.
    chosenWords.sort((a, b) => PUZZLES[a.k]!.level - PUZZLES[b.k]!.level);
    state.order = chosenWords.map((w) => w.k);
    state.labels = chosenWords.map((w) => w.label);
  }

  function create(rules: KelimeYarisiRules, players: number, seed: number, recent: readonly string[] = []): KelimeYarisiState {
    const zero = () => Array.from({ length: players }, () => 0);
    const state: KelimeYarisiState = {
      rules, players, rng: seed >>> 0, phase: "play", round: 0, scores: zero(), order: [], labels: [], question: 0, stage: "solve", clock: 0, limit: 0, letters: "", hints: [], found: [], gaveUp: [], wrong: [], ready: [], gained: [], times: zero(), luck: [], fastest: null, result: null, winners: null, events: [], eventId: 0,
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
    state.found.forEach((f, seat) => (state.times[seat]! += f ? f.ms : fullTime(state)));
    const first = order[0];
    if (first && (state.fastest === null || first.ms < state.fastest.ms)) state.fastest = first;
    state.stage = "reveal";
    state.clock = 0;
    state.limit = YARIS_REVEAL;
    emit(state, "reveal", first ? first.seat : -1, current(state).answers[0]!);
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
    } else if (current(state).answers.includes(move.word)) {
      const first = state.found.every((f) => f === null);
      state.found[seat] = { ms: state.clock, word: move.word };
      if (first) state.limit = Math.min(state.limit, state.clock + YARIS_AFTER_FIRST + extraTime(state.letters.length));
      emit(state, first ? "foundFirst" : "found", seat, Math.round(state.clock / 100) / 10);
    } else {
      // Yanlış deneme yalnız deneyene görünür; ceza yok.
      state.wrong[seat] = { word: move.word, n: (state.wrong[seat]?.n ?? 0) + 1 };
      return state;
    }
    if (waiting(state).length === 0) reveal(state);
    return state;
  }

  /** Tek bir konu seçiliyse kategori zaten bellidir: baştan yazılır. */
  function categoryAt(state: KelimeYarisiState): number {
    const picked = multiPicked(state.rules.categories);
    return picked.length === 1 && !bank.vague.includes(picked[0]!) ? 0 : YARIS_CATEGORY_AT;
  }

  /** Her `YARIS_HINT_EVERY`de bir harf (uzun kelimede başta ikişer) daha açılır; biri kelimeyi bulsa da sürer. */
  const hintsOpen = (state: KelimeYarisiState): number => (state.stage === "solve" ? Math.min(state.hints.length, lettersOpen(state.letters.length, state.clock)) : 0);

  function hintFor(state: KelimeYarisiState): (string | null)[] {
    const open = state.hints.slice(0, hintsOpen(state));
    return [...current(state).answers[0]!].map((ch, i) => (open.includes(i) ? ch : null));
  }

  /** Sıradaki harfin açılacağı an; hepsi açıldıysa yok. */
  const nextHint = (state: KelimeYarisiState): number[] => (hintsOpen(state) < state.hints.length ? [(Math.floor(state.clock / YARIS_HINT_EVERY) + 1) * YARIS_HINT_EVERY] : []);

  function viewFor(state: KelimeYarisiState, seat: number): KelimeYarisiView {
    const open = state.stage === "reveal";
    const { answers, gap, meaning } = current(state);
    const word = state.found[seat]?.word ?? null;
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
      gap,
      category: open || categoryAt(state) <= state.clock ? state.labels[state.question]! : null,
      clock: state.clock,
      limit: state.limit,
      hint: hintFor(state),
      found: state.found.map((f) => f?.ms ?? null),
      word,
      passed: state.gaveUp.flatMap((g, s) => (g ? [s] : [])),
      wrong: state.wrong[seat]!,
      answers: open ? answers : null,
      // Anlam cevabı ele verir: yalnız kelimeyi bulana, kelime açılınca herkese.
      meaning: meaning !== undefined && (open || word === answers[0]) ? meaning : null,
      gained: open ? state.gained : null,
      times: state.times,
    };
  }

  return {
    id: bank.id,
    seats: [2, 3, 4],
    fields: bank.fields,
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
    parseMove: (raw) => parseRaceMove(raw, bank.alphabet),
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
        const marks = [state.limit, ...(state.stage === "solve" ? [...nextHint(state), categoryAt(state)] : [])].filter((t) => t > state.clock);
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
    decide: (view) => decideRace(view, bank.answersFor),
  };
}
