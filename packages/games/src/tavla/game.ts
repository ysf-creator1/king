/**
 * Tavla motoru: 2 kişi, kırma, kapı, toplama, mars; maç sayıya kadar (docs/kurallar/tavla.md).
 * Turnuva tavlası aynı motoru katlama küpü, Crawford ve üçlü marsla kullanır (docs/kurallar/turnuva-tavlasi.md).
 */
import { IllegalMove, clone, emit, randomInt, type GameEvent, type GameModule, type Phase, type PlayLevel, type RoundNote, type RoundResult, type RuleField } from "../core.js";
import { decideTavla, decideTurnuva } from "./ai.js";
import { settledEnding } from "./ending.js";
import {
  BAR,
  CHECKERS,
  OFF,
  TAVLA_FIELDS,
  TURNUVA_FIELDS,
  allTurns,
  applyStep,
  closedOut,
  gamePoints,
  endingKind,
  lateGame,
  mayHitRun,
  parseTavlaMove,
  sideKey,
  startSide,
  type Cube,
  type Ending,
  type Resign,
  type Side,
  type TavlaMove,
  type TavlaRules,
  type TavlaView,
  type TurnuvaRules,
} from "./view.js";

const PLAYERS = 2;

type AnyRules = TavlaRules | TurnuvaRules;

export interface TavlaState<R extends AnyRules = TavlaRules> {
  readonly rules: R;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  turn: number;
  step: "roll" | "move";
  dice: number[];
  opening: number[] | null;
  /** 0. oyuncunun pulları kendi gözünden; 1. oyuncununki onun gözünden. */
  sides: number[][];
  /** Turnuvada küp; tek oyun tavlada null. */
  cube: Cube | null;
  /** Crawford oyunu oynandı mı (bir kez oynanır). */
  crawfordDone?: boolean;
  /** Sonuç kesinleşince kaybedene sorulur (eski kayıtlarda yok). */
  ending?: Ending | null;
  /** Son pes etme ya da pes teklifi; tur değişince silinir (eski kayıtlarda yok). */
  resign?: Resign | null;
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

type State = TavlaState<AnyRules>;

const die = (state: State) => randomInt(state, 6) + 1;
const sideOf = (state: State, seat: number): Side => ({ me: state.sides[seat]!, op: state.sides[1 - seat]! });
const usesCube = (rules: AnyRules): rules is TurnuvaRules => "crawford" in rules;

/**
 * Oyunun başı: ikisi birer zar atar, büyük atan iki zarla başlar. `starter` verilirse (düz tavlada
 * önceki oyunu kazanan) ilk zar atılmaz: o oyuncu kendi zarını atarak başlar (kahvehane adeti).
 */
function setUp(state: State, crawford = false, starter: number | null = null): void {
  state.sides = [startSide(), startSide()];
  state.ending = null;
  state.resign = null;
  state.cube = usesCube(state.rules) ? { value: 1, owner: null, offer: null, crawford } : null;
  if (starter !== null) {
    state.opening = null;
    state.turn = starter;
    state.dice = [];
    state.step = "roll";
    state.result = null;
    state.phase = "play";
    emit(state, "winnerStarts", starter);
    return;
  }
  let a = die(state);
  let b = die(state);
  while (a === b) {
    a = die(state);
    b = die(state);
  }
  state.opening = [a, b];
  state.turn = a > b ? 0 : 1;
  state.dice = [a, b];
  state.step = "move";
  state.result = null;
  state.phase = "play";
  // Değer: başlayanın zarı önce ("5-3": başlayan 5, öbürü 3 attı).
  emit(state, "opening", state.turn, a > b ? `${a}-${b}` : `${b}-${a}`);
  skipIfStuck(state);
}

/**
 * Sıra karşıya geçer. Karşının kırık pulu var ve altı kapı da kapalıysa boşuna zar atmaz: bir kapı
 * açılana kadar aynı oyuncu üst üste atar (kullanıcı kararı, 26.12.2026). Art arda bir kez duyurulur.
 */
function passTurn(state: State): void {
  const seat = state.turn;
  const next = 1 - seat;
  state.step = "roll";
  state.dice = [];
  state.resign = null;
  if (!closedOut(sideOf(state, next)) || closedOut(sideOf(state, seat))) {
    state.turn = next;
    return;
  }
  const last = state.events.findLast((e) => e.seat === next);
  if (last?.type !== "closed") emit(state, "closed", next);
}

const KIND_POINTS: Readonly<Record<Ending["kind"], number>> = { won: 1, mars: 2, backgammon: 3 };

/** Kaybeden artık yetişemiyorsa ona sorulur: oyun bitsin mi (docs/kurallar/tavla.md → Kesinleşen oyun). */
function askIfSettled(state: State): void {
  if (state.ending) return;
  const settled = settledEnding(state.sides, state.turn, state.rules);
  if (settled) state.ending = { ...settled, points: KIND_POINTS[settled.kind] * (state.cube?.value ?? 1), answer: null };
}

/** Oynanacak yer yoksa sıra geçer. */
function skipIfStuck(state: State): void {
  if (allTurns(sideOf(state, state.turn), state.dice, mayHitRun(state.rules)).length > 0) return;
  // Kırık pulu girecek yer yoksa ayrı söylenir: oyuncu nedenini görsün.
  emit(state, sideOf(state, state.turn).me[BAR]! > 0 ? "noMoveBar" : "noMove", state.turn, state.dice.join("-"));
  passTurn(state);
}

function create<R extends AnyRules>(rules: R, _players: number, seed: number): TavlaState<R> {
  const state: TavlaState<R> = { rules, rng: seed >>> 0, phase: "play", round: 0, scores: [0, 0], turn: 0, step: "roll", dice: [], opening: null, sides: [], cube: null, result: null, winners: null, events: [], eventId: 0 };
  setUp(state);
  return state;
}

/** Oyun biter: kazanan sayıyı alır; maç biterse "over". Turnuvada Crawford oyunu sırası belirlenir. */
function finishGame(state: State, seat: number, points: number, ...notes: RoundNote[]): void {
  state.scores[seat]! += points;
  const deltas = [0, 0];
  deltas[seat] = points;
  state.result = { deltas, winner: seat, notes };
  state.phase = state.scores[seat]! >= state.rules.matchTo ? "over" : "roundOver";
  if (state.phase === "over") state.winners = [seat];
  state.dice = [];
  emit(state, "finish", seat);
}

/** Pes: oyun, o anki konumun sayısıyla karşıya yazılır. */
function giveUp(state: State, resign: Resign): void {
  const { seat, kind, points } = resign;
  state.resign = { ...resign, answer: "yes" };
  // Yazısı yok: ortadaki kart ve oyun özeti söyler.
  emit(state, "resign", seat);
  finishGame(state, 1 - seat, points, { code: kind, seat: 1 - seat, n: points }, { code: "resigned", seat });
}

function apply<R extends AnyRules>(input: TavlaState<R>, seat: number, move: TavlaMove): TavlaState<R> {
  if (input.phase !== "play") throw new IllegalMove("phase");
  const ending = input.ending ?? null;
  if (move.type === "concede" || move.type === "playOn") {
    if (ending?.answer !== null || ending.seat !== seat) throw new IllegalMove("turn");
    const state = clone(input);
    state.ending = { ...ending, answer: move.type };
    if (move.type === "playOn") emit(state, "playOn", seat);
    else finishGame(state, 1 - seat, ending.points, { code: ending.kind, seat: 1 - seat, n: ending.points }, { code: "conceded", seat });
    return state;
  }
  if (ending?.answer === null) throw new IllegalMove("ending");
  const asked = input.resign ?? null;
  if (move.type === "resignYes" || move.type === "resignNo") {
    if (asked?.answer !== null || asked.seat !== seat) throw new IllegalMove("turn");
    const state = clone(input);
    if (move.type === "resignYes") giveUp(state, asked);
    else {
      state.resign = { ...asked, answer: "no" };
      emit(state, "resignNo", seat);
    }
    return state;
  }
  if (asked?.answer === null) throw new IllegalMove("resign");
  const offer = input.cube?.offer ?? null;
  if (move.type === "take" || move.type === "drop") {
    if (offer === null || seat !== 1 - offer) throw new IllegalMove("turn");
    const state = clone(input);
    const cube = state.cube!;
    if (move.type === "take") {
      state.cube = { ...cube, value: cube.value * 2, owner: seat, offer: null };
      emit(state, "accept", seat, cube.value * 2);
    } else {
      emit(state, "drop", seat, cube.value);
      finishGame(state, offer, cube.value, { code: "dropped", seat, n: cube.value });
    }
    return state;
  }
  if (input.turn !== seat || offer !== null) throw new IllegalMove("turn");
  const state = clone(input);
  if (move.type === "double") {
    const cube = state.cube;
    if (cube === null || state.step !== "roll" || cube.crawford || (cube.owner !== null && cube.owner !== seat) || state.scores[seat]! >= state.rules.matchTo) throw new IllegalMove("cube");
    state.cube = { ...cube, offer: seat };
    emit(state, "double", seat, cube.value * 2);
    return state;
  }
  if (move.type === "resign" || move.type === "askResign") {
    if (state.step !== "roll" || !lateGame([sideOf(state, 0)])) throw new IllegalMove("resign");
    const loser = move.type === "resign" ? seat : 1 - seat;
    const kind = endingKind(state.sides[loser]!, state.rules);
    const resign: Resign = { seat: loser, by: seat, kind, points: KIND_POINTS[kind] * (state.cube?.value ?? 1), answer: null };
    if (move.type === "resign") giveUp(state, resign);
    else {
      // Cezasız ve tekrar sorulabilir; karşısı soruya boğulmasın diye bir turda bir kez.
      if (asked !== null) throw new IllegalMove("resign");
      state.resign = resign;
    }
    return state;
  }
  if (move.type === "roll") {
    if (state.step !== "roll") throw new IllegalMove("step");
    state.dice = [die(state), die(state)];
    state.step = "move";
    state.opening = null;
    emit(state, "roll", seat, state.dice.join("-"));
    skipIfStuck(state);
    return state;
  }
  if (state.step !== "move") throw new IllegalMove("step");
  // Adımlar sırayla geçerli olmalı ve sonuç izinli bir sıranınkiyle aynı olmalı (zarın çoğu, büyük zar).
  let side: Side | null = sideOf(state, seat);
  const hitsBefore = side.op[25]!;
  const hitRun = mayHitRun(state.rules);
  for (const step of move.steps) {
    side = side && applyStep(side, step, hitRun);
    if (side === null) throw new IllegalMove("step");
  }
  const allowed = allTurns(sideOf(state, seat), state.dice, hitRun);
  const used = [...move.steps.map((s) => s.die)].sort().join();
  if (!allowed.some((t) => sideKey(t.result) === sideKey(side!) && [...t.steps.map((s) => s.die)].sort().join() === used)) throw new IllegalMove("turn");
  state.sides[seat] = [...side!.me];
  state.sides[1 - seat] = [...side!.op];
  emit(state, side!.op[25]! > hitsBefore ? "hit" : "move", seat, move.steps.map((s) => `${s.from}/${s.die}`).join(" "));
  if (side!.me[OFF] === CHECKERS) {
    const points = gamePoints(side!.op, state.rules) * (state.cube?.value ?? 1);
    finishGame(state, seat, points, { code: endingKind(side!.op, state.rules), seat, n: points });
    return state;
  }
  passTurn(state);
  askIfSettled(state);
  return state;
}

function viewFor<R extends AnyRules>(state: TavlaState<R>, seat: number): TavlaView<R> {
  return {
    me: seat,
    players: PLAYERS,
    phase: state.phase,
    turn: state.phase === "play" ? state.turn : null,
    round: state.round,
    scores: state.scores,
    rules: state.rules,
    events: state.events,
    result: state.result,
    winners: state.winners,
    step: state.step,
    dice: state.dice,
    sides: [sideOf(state, 0), sideOf(state, 1)],
    opening: state.opening,
    cube: state.cube,
    ending: state.ending ?? null,
    resign: state.resign ?? null,
  };
}

function makeTavla<R extends AnyRules>(id: string, fields: readonly RuleField<R>[], decide: (view: TavlaView<R>, level: PlayLevel, random: () => number) => TavlaMove): GameModule<TavlaState<R>, TavlaView<R>, TavlaMove, R> {
  return {
    id,
    seats: [PLAYERS],
    fields,
    create,
    // Sonuç kesinleştiyse kaybeden, pes teklif edildiyse teklifi alan, küp teklif edildiyse karşı taraf karar verir.
    acting: (state) => (state.phase !== "play" ? [] : state.ending?.answer === null ? [state.ending.seat] : state.resign?.answer === null ? [state.resign.seat] : state.cube?.offer != null ? [1 - state.cube.offer] : [state.turn]),
    apply,
    next(input) {
      if (input.phase !== "roundOver") throw new IllegalMove("phase");
      const state = clone(input);
      state.round++;
      // Crawford: biri maça bir sayı kalınca ilk oyunda küp yok (bir kez).
      const rules = state.rules as AnyRules;
      const crawford = usesCube(rules) && rules.crawford && !state.crawfordDone && Math.max(...state.scores) === rules.matchTo - 1;
      if (crawford) state.crawfordDone = true;
      // Düz tavlada önceki oyunu kazanan başlar (kullanıcı kararı, 22.12.2026); turnuvada her oyun ilk zarla.
      const winner = usesCube(rules) ? null : (input.result?.winner ?? null);
      setUp(state, crawford, winner);
      return state;
    },
    phase: (state) => state.phase,
    viewFor,
    parseMove: parseTavlaMove,
    decide,
    expert: (view, random) => decide(view, "expert", random),
  };
}

export const tavlaGame = makeTavla<TavlaRules>("tavla", TAVLA_FIELDS, decideTavla);
export const turnuvaGame = makeTavla<TurnuvaRules>("turnuvaTavla", TURNUVA_FIELDS, decideTurnuva);
export type TurnuvaState = TavlaState<TurnuvaRules>;
