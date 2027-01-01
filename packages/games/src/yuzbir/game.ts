/** 101 motoru: 4 kişi, 21/22 taş, 101 ile açma, işleme, cezalar (docs/kurallar/101.md). */
import { IllegalMove, clone, emit, leaders, randomInt, shuffled, type GameEvent, type GameModule, type Phase, type RoundNote, type RoundResult } from "../core.js";
import { FAKE, TILE_COUNT, WILD, faceOf, kindOf, okeyFor } from "../tiles/tiles.js";
import { decideYuzBir } from "./ai.js";
import {
  FINE,
  NOT_OPENED,
  MAX_UNDOS,
  OKEY_LOST,
  OPEN_PAIRS,
  OPEN_POINTS,
  YUZBIR_FIELDS,
  discardFine,
  extendMeld,
  handPoints,
  layProblem,
  parseYuzBirMove,
  partnerOf,
  placesFor,
  readGroups,
  swapFor,
  swapMeld,
  type OpenKind,
  type TableMeld,
  type YuzBirMove,
  type YuzBirRules,
  type YuzBirView,
} from "./view.js";

const PLAYERS = 4;

/** Yere yapılan bir işten önceki hâl (yalnız sıradaki oyuncunun eli ve herkesin gördüğü masa). */
type Before = Pick<YuzBirState, "table" | "okeyBy" | "nextMeld" | "opened" | "need" | "fines" | "must" | "fromHand"> & { hand: number[] };

export interface YuzBirState {
  readonly rules: YuzBirRules;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  starter: number;
  turn: number;
  step: "draw" | "play";
  hands: number[][];
  pile: number[];
  indicator: number;
  discards: number[][];
  table: TableMeld[];
  /** Yerdeki okeyleri kim koydu (taş → koltuk): okeyi başkası alırsa ceza ona yazılır. */
  okeyBy: Record<number, number>;
  nextMeld: number;
  opened: (OpenKind | null)[];
  need: { points: number; pairs: number };
  fines: number[];
  drawn: number | null;
  must: number | null;
  declined: boolean;
  /** Sıradaki oyuncu elini bu turda açtı ve başkasının perine dokunmadı: şimdi biterse elden biter. */
  fromHand: boolean;
  /** Bu turda yere yapılan işler, en yenisi sonda; taş atılınca boşalır. */
  undo: Before[];
  /** Bu turda kaç kez geri alındı (`MAX_UNDOS`). */
  undone: number;
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

function deal(state: YuzBirState): void {
  const tiles = shuffled(
    state,
    Array.from({ length: TILE_COUNT }, (_, i) => i),
  );
  const at = tiles.findIndex((t) => kindOf(t) !== FAKE);
  state.indicator = tiles.splice(at, 1)[0]!;
  state.hands = Array.from({ length: PLAYERS }, (_, seat) => tiles.splice(0, seat === state.starter ? 22 : 21));
  state.pile = tiles;
  state.turn = state.starter;
  state.step = "play";
  state.discards = Array.from({ length: PLAYERS }, () => []);
  state.table = [];
  state.okeyBy = {};
  state.nextMeld = 0;
  state.opened = Array.from({ length: PLAYERS }, () => null);
  state.need = { points: OPEN_POINTS, pairs: OPEN_PAIRS };
  state.fines = Array.from({ length: PLAYERS }, () => 0);
  state.drawn = null;
  state.must = null;
  state.declined = false;
  state.fromHand = false;
  state.undo = [];
  state.undone = 0;
  state.result = null;
  state.phase = "play";
  emit(state, "deal", state.starter);
}

function create(rules: YuzBirRules, _players: number, seed: number): YuzBirState {
  const state = { rules, rng: seed >>> 0, round: 0, scores: [0, 0, 0, 0], starter: 0, winners: null, events: [], eventId: 0 } as unknown as YuzBirState;
  state.starter = randomInt(state, PLAYERS);
  deal(state);
  return state;
}

/** Yere yapılacak işten önce çağrılır: `undo` buraya döner. */
function keep(state: YuzBirState, seat: number): void {
  const { table, okeyBy, nextMeld, opened, need, fines, must, fromHand } = state;
  state.undo.push(clone({ hand: state.hands[seat]!, table, okeyBy, nextMeld, opened, need, fines, must, fromHand }));
}

const canUndo = (state: YuzBirState): boolean => state.phase === "play" && (state.undo?.length ?? 0) > 0 && state.undone < MAX_UNDOS;

/** Eli kapatır. `winner` null: ortadaki taşlar bitti, herkes elinde kalanı yazar. */
/** `winnerFactor`: bitenin katı (elden bitince yalnız onunki 2 katına çıkar; rakiplerin cezası `factor`). */
function endRound(state: YuzBirState, winner: number | null, factor: number, notes: RoundNote[], winnerFactor = factor): void {
  const okey = okeyFor(state.indicator);
  const deltas = state.hands.map((hand, seat) => {
    const fine = state.fines[seat]!;
    if (seat === winner) return fine - FINE * winnerFactor;
    if (winner !== null && state.rules.partners && seat === partnerOf(winner)) return fine;
    const open = state.opened[seat]!;
    if (open === null) return fine + NOT_OPENED * factor;
    return fine + handPoints(hand, okey) * factor * (open === "pairs" ? 2 : 1);
  });
  state.opened.forEach((open, seat) => {
    const spared = seat === winner || (winner !== null && state.rules.partners && seat === partnerOf(winner));
    if (open === null && !spared) notes.push({ code: "notOpened", seat, n: NOT_OPENED * factor });
    // Toplamın içinde kaybolmasın: elde kalan okeyin yazdığı ayrıca söylenir (açmayan okey için ayrıca yazmaz).
    const okeys = open === null || spared ? 0 : state.hands[seat]!.filter((t) => faceOf(t, okey) === WILD).length;
    if (okeys > 0) notes.push({ code: "okeyLeft", seat, n: okeys * FINE * factor * (open === "pairs" ? 2 : 1) });
  });
  state.fines.forEach((n, seat) => {
    if (n > 0) notes.push({ code: "fines", seat, n });
  });
  state.scores = state.scores.map((s, seat) => s + deltas[seat]!);
  state.result = { deltas, winner, notes };
  state.phase = state.round + 1 >= state.rules.rounds ? "over" : "roundOver";
  if (state.phase === "over") {
    const totals = state.rules.partners ? state.scores.map((s, seat) => s + state.scores[partnerOf(seat)]!) : state.scores;
    state.winners = leaders(totals, true);
  }
  emit(state, winner === null ? "draw-round" : "finish", winner ?? -1);
}

function apply(input: YuzBirState, seat: number, move: YuzBirMove): YuzBirState {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  const state = clone(input);
  // Bu alan eklenmeden önce kaydedilmiş oyunlar.
  state.okeyBy ??= {};
  state.undo ??= [];
  state.undone ??= 0;
  const hand = state.hands[seat]!;
  const okey = okeyFor(state.indicator);
  const left = (seat + PLAYERS - 1) % PLAYERS;
  if ((move.type === "draw") !== (state.step === "draw")) throw new IllegalMove("step");
  switch (move.type) {
    case "draw": {
      let tile: number;
      if (move.from === "left") {
        const pile = state.discards[left]!;
        if (pile.length === 0 || state.declined) throw new IllegalMove("empty");
        tile = pile.pop()!;
        state.must = tile;
        emit(state, "take", seat, tile);
      } else {
        tile = state.pile.shift()!;
        emit(state, "draw", seat);
      }
      hand.push(tile);
      state.drawn = tile;
      state.step = "play";
      return state;
    }
    case "putBack": {
      if (state.must === null) throw new IllegalMove("must");
      hand.splice(hand.indexOf(state.must), 1);
      state.discards[left]!.push(state.must);
      state.must = null;
      state.drawn = null;
      // Aldığı taş geri gitti: önceki işler o taşlı ele dönemez.
      state.undo = [];
      state.declined = true;
      state.step = "draw";
      emit(state, "putBack", seat);
      return state;
    }
    case "lay": {
      const problem = layProblem({ hand, okey, need: state.need, opened: state.opened, me: seat, must: state.must }, move.groups);
      if (problem !== null) throw new IllegalMove(problem);
      keep(state, seat);
      const laying = readGroups(move.groups, okey)!;
      const tiles = new Set(move.groups.flat());
      state.hands[seat] = hand.filter((t) => !tiles.has(t));
      if (state.must !== null && tiles.has(state.must)) state.must = null;
      for (const meld of laying.melds) state.table.push({ ...meld, id: state.nextMeld++, seat });
      for (const tile of tiles) if (faceOf(tile, okey) === WILD) state.okeyBy[tile] = seat;
      if (state.opened[seat] === null) {
        state.opened[seat] = laying.kind;
        state.fromHand = true;
        if (state.rules.rising) {
          if (laying.kind === "pairs") state.need.pairs = Math.max(state.need.pairs, move.groups.length + 1);
          else state.need.points = Math.max(state.need.points, laying.points + 1);
        }
        emit(state, laying.kind === "pairs" ? "openPairs" : "open", seat, laying.kind === "pairs" ? move.groups.length : laying.points);
      } else {
        emit(state, "lay", seat);
      }
      return state;
    }
    case "add": {
      const at = state.table.findIndex((m) => m.id === move.meld);
      const meld = state.table[at];
      if (meld === undefined || !hand.includes(move.tile) || state.opened[seat] === null) throw new IllegalMove("add");
      if (hand.length < 2) throw new IllegalMove("last");
      if (!placesFor(meld, move.tile, okey).includes(move.end)) throw new IllegalMove("fit");
      keep(state, seat);
      hand.splice(hand.indexOf(move.tile), 1);
      state.table[at] = extendMeld(meld, move.tile, move.end, okey);
      if (meld.seat !== seat) state.fromHand = false;
      if (faceOf(move.tile, okey) === WILD) state.okeyBy[move.tile] = seat;
      if (state.must === move.tile) state.must = null;
      emit(state, "add", seat, move.tile);
      return state;
    }
    case "swap": {
      const at = state.table.findIndex((m) => m.id === move.meld);
      const meld = state.table[at];
      if (meld === undefined || !hand.includes(move.tile) || state.opened[seat] === null) throw new IllegalMove("swap");
      const wild = swapFor(meld, move.tile, okey);
      if (wild === null) throw new IllegalMove("fit");
      keep(state, seat);
      hand.splice(hand.indexOf(move.tile), 1, wild);
      state.table[at] = swapMeld(meld, move.tile, wild, okey);
      if (meld.seat !== seat) state.fromHand = false;
      if (state.must === move.tile) state.must = null;
      const owner = state.okeyBy[wild] ?? meld.seat;
      delete state.okeyBy[wild];
      emit(state, "okeyTaken", seat, move.tile);
      // Okeyini kaptıran ceza yazar; kendi okeyini ya da eşininkini alınca ceza yok.
      if (owner !== seat && !(state.rules.partners && owner === partnerOf(seat))) {
        state.fines[owner]! += OKEY_LOST;
        emit(state, "okeyLost", owner, OKEY_LOST);
      }
      return state;
    }
    case "undo": {
      if (!canUndo(state)) throw new IllegalMove("undo");
      const { hand: before, ...rest } = state.undo.pop()!;
      state.hands[seat] = before;
      Object.assign(state, rest);
      state.undone++;
      emit(state, "undo", seat);
      return state;
    }
    case "discard": {
      const at = hand.indexOf(move.tile);
      if (at === -1) throw new IllegalMove("tile");
      if (state.must !== null) throw new IllegalMove("must");
      const withOkey = faceOf(move.tile, okey) === WILD;
      const fine = discardFine({ hand, okey, table: state.table, rules: state.rules }, move.tile);
      hand.splice(at, 1);
      state.discards[seat]!.push(move.tile);
      state.drawn = null;
      state.undo = [];
      state.undone = 0;
      // İşleme sınırı tur başınadır.
      for (const meld of state.table as { added?: unknown }[]) delete meld.added;
      emit(state, "discard", seat, move.tile);
      if (hand.length === 0) {
        const open = state.opened[seat]!;
        // Elden bitme: bütün taşlar bu turda kendi perleri olarak indi (başkaları açmış olsa da). Bitenin kazancı
        // 2 katına çıkar, rakiplerin cezası değişmez (kullanıcı kararı, 22.12.2026). Başkasının perine taş işleyen
        // ya da oradan okey alan elden bitmiş sayılmaz (kullanıcı kararı, 26.12.2026).
        const fromHand = state.fromHand;
        const factor = (withOkey ? 2 : 1) * (open === "pairs" ? 2 : 1);
        const winnerFactor = factor * (fromHand ? 2 : 1);
        const notes: RoundNote[] = [{ code: "finished", seat, n: FINE * winnerFactor }];
        if (fromHand) notes.push({ code: "fromHand" });
        if (open === "pairs") notes.push({ code: "pairs" });
        if (withOkey) notes.push({ code: "okeyDiscard" });
        endRound(state, seat, factor, notes, winnerFactor);
        return state;
      }
      if (fine !== null) {
        state.fines[seat]! += FINE;
        emit(state, fine === "okey" ? "penaltyOkey" : fine === "fits" ? "penaltyFits" : "penaltySwap", seat, FINE);
      }
      state.turn = (seat + 1) % PLAYERS;
      state.step = "draw";
      state.declined = false;
      state.fromHand = false;
      if (state.pile.length === 0) endRound(state, null, 1, [{ code: "pileEmpty" }]);
      return state;
    }
  }
}

function viewFor(state: YuzBirState, seat: number): YuzBirView {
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
    hand: state.hands[seat]!,
    handCounts: state.hands.map((h) => h.length),
    indicator: state.indicator,
    okey: okeyFor(state.indicator),
    pileCount: state.pile.length,
    discards: state.discards,
    table: state.table,
    opened: state.opened,
    need: state.need,
    fines: state.fines,
    drawn: state.turn === seat ? state.drawn : null,
    must: state.must,
    declined: state.declined,
    canUndo: canUndo(state),
  };
}

export const yuzBirGame: GameModule<YuzBirState, YuzBirView, YuzBirMove, YuzBirRules> = {
  id: "yuzBir",
  seats: [PLAYERS],
  fields: YUZBIR_FIELDS,
  partnered: (rules) => rules.partners,
  create,
  acting: (state) => (state.phase === "play" ? [state.turn] : []),
  apply,
  next(input) {
    if (input.phase !== "roundOver") throw new IllegalMove("phase");
    const state = clone(input);
    state.round++;
    state.starter = (state.starter + 1) % PLAYERS;
    deal(state);
    return state;
  },
  phase: (state) => state.phase,
  viewFor,
  parseMove: parseYuzBirMove,
  decide: decideYuzBir,
};
