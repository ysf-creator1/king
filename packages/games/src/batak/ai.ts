/**
 * Batak yapay zekâsı: yalnız görüşe bakar.
 * - Kolay: elini kabaca sayar, ihaleye bazen fazla girer; yasal kartlardan çoğu zaman rastgele atar.
 * - Orta: el sayımına göre ihale; alabildiği eli ucuza alır, alamıyorsa en küçüğünü atar.
 * - Zor: görülmeyen kartları defalarca dağıtıp eli sonuna kadar oynatır; ihaleyi, kozu ve kartı buna göre seçer.
 */
import { pickRandom, type Level } from "../core.js";
import { SUITS, rankOf, suitOf, type CardId, type Suit } from "../cards/tricks.js";
import { bestCard, dealUnknown, playout, policyCard, toHand, type SimTable } from "../cards/sim.js";
import { MAX_BID, PASS, SPADES_OVER, lowestBid, playableCards, spadesPoints, teamsOf, trickRules, type BatakMove, type BatakView } from "./view.js";

/** Bu kozla alınması beklenen el sayısı. */
export function countTricks(hand: readonly CardId[], trump: Suit): number {
  let total = 0;
  const trumps = hand.filter((c) => suitOf(c) === trump).length;
  for (const suit of SUITS) {
    const ranks = hand.filter((c) => suitOf(c) === suit).map(rankOf);
    const has = (r: number) => ranks.includes(r as never);
    const n = ranks.length;
    if (suit === trump) {
      total += (has(14) ? 1 : 0) + (has(13) ? 0.9 : 0) + (has(12) ? 0.75 : 0) + (has(11) ? 0.5 : 0) + (has(10) ? 0.3 : 0) + Math.max(0, n - 3) * 0.75;
    } else {
      total += (has(14) ? 0.9 : 0) + (has(13) && n >= 2 ? 0.6 : has(13) ? 0.2 : 0) + (has(12) && n >= 3 ? 0.25 : 0);
      if (trumps >= 4 && n <= 1) total += n === 0 ? 0.9 : 0.5;
    }
  }
  return total;
}

const bestTrump = (hand: readonly CardId[]): { suit: Suit; tricks: number } =>
  SUITS.map((suit) => ({ suit, tricks: countTricks(hand, suit) })).reduce((a, b) => (b.tricks > a.tricks ? b : a));

function tableOf(view: BatakView): SimTable {
  return {
    me: view.me,
    players: view.players,
    hand: view.hand,
    handCounts: view.handCounts,
    trick: view.trick,
    history: view.history,
    trump: view.trump,
    broken: view.broken,
    turn: view.me,
    tricks: view.tricks,
    rules: trickRules(view.rules),
    team: teamsOf(view.rules),
    declarer: view.declarer,
    // Koz maçada sözünü tutan, 3 fazla alıp batmamak için bir fazladan sonra el almaktan kaçar.
    ...(view.rules.mode === "spades" && view.step === "play" ? { enough: view.bids.map((b) => b! + 1) } : {}),
  };
}

/** El sonu puanı: benimki eksi rakiplerin ortalaması. */
function utilityOf(view: BatakView): (tricks: readonly number[]) => number {
  const { rules, me, declarer, contract, bids } = view;
  const teams = teamsOf(rules);
  const side = (tricks: readonly number[], seat: number) => tricks.reduce((sum, n, s) => sum + (teams[s] === teams[seat] ? n : 0), 0);
  return (tricks) => {
    let total = 0;
    let others = 0;
    for (let seat = 0; seat < tricks.length; seat++) {
      let points: number;
      const won = side(tricks, seat);
      if (rules.mode === "spades") points = spadesPoints(bids[seat]!, won);
      else if (teams[seat] === teams[declarer!]) points = won < contract! ? -contract! : won;
      else points = won === 0 && rules.zeroPenalty ? -contract! : won;
      if (teams[seat] === teams[me]) total += points / (rules.mode === "partners" ? 2 : 1);
      else {
        total -= points / (rules.mode === "partners" ? 2 : 3);
        others++;
      }
    }
    // Eşitlikte bir el fazlası söz tutmayı güvenceye alır; koz maçada fazlası tehlikedir.
    const spare = rules.mode === "spades" ? Math.min(side(tricks, me), bids[me]! + 1) : side(tricks, me);
    return total + 0.02 * spare * Math.sign(others);
  };
}

/**
 * Açık el varken benzetim: yerdeki el bilinir, yalnız öbür iki kapalı el dağıtılır. İhaleci iki elin de
 * kartını seçer, rakipler de açık eli görerek oynar.
 */
function bestWithOpenHand(view: BatakView, legal: readonly CardId[], samples: number, random: () => number): CardId {
  if (legal.length === 1) return legal[0]!;
  const open = view.openSeat!;
  const table: SimTable = { ...tableOf(view), turn: view.turn!, gone: view.openHand, handCounts: view.handCounts.map((n, seat) => (seat === open ? 0 : n)) };
  const utility = utilityOf(view);
  const totals = legal.map(() => 0);
  for (let i = 0; i < samples; i++) {
    const dealt = dealUnknown(table, random);
    dealt[open] = toHand(view.openHand);
    legal.forEach((card, at) => (totals[at]! += utility(playout(table, dealt, card))));
  }
  return legal[totals.indexOf(Math.max(...totals))]!;
}

/** Bu kozla ihaleyi alırsam kaç el alırım: dağılım (0..13 el için olasılık). */
function trickOdds(view: BatakView, trump: Suit, leader: number, samples: number, random: () => number): number[] {
  const table: SimTable = { ...tableOf(view), trump, declarer: null, trick: [], history: [], turn: leader, handCounts: [13, 13, 13, 13] };
  const teams = teamsOf(view.rules);
  const odds = Array.from({ length: MAX_BID + 1 }, () => 0);
  for (let i = 0; i < samples; i++) {
    const tricks = playout(table, dealUnknown(table, random), null);
    odds[tricks.reduce((sum, n, s) => sum + (teams[s] === teams[view.me] ? n : 0), 0)]! += 1 / samples;
  }
  return odds;
}

const atLeast = (odds: readonly number[], n: number) => odds.slice(n).reduce((a, b) => a + b, 0);

function bidFor(view: BatakView, level: Level, random: () => number): number {
  const lowest = lowestBid(view);
  const { mode } = view.rules;
  if (mode === "spades") {
    const guess = countTricks(view.hand, "S");
    if (level === "hard") {
      const odds = trickOdds(view, "S", (view.dealer + 1) % 4, 400, random);
      // Sözden 3 fazlası da batırır; oyuncu el almaktan kaçabildiği için fazlanın yalnız bir kısmı sayılır.
      const value = (n: number) => n * (2 * (atLeast(odds, n) - 0.35 * atLeast(odds, n + SPADES_OVER)) - 1);
      let best = 1;
      for (let n = 2; n <= MAX_BID; n++) if (value(n) > value(best)) best = n;
      return best;
    }
    const noise = level === "easy" ? (random() - 0.4) * 3 : 0;
    return Math.min(MAX_BID, Math.max(1, Math.floor(guess + noise)));
  }
  if (lowest === null) return PASS;
  const { suit, tricks } = bestTrump(view.hand);
  // Eşin ortalama üç el getirir.
  const partners = mode === "partners";
  const partner = partners ? 3 : 0;
  // Eşi en yüksek sözdeyse ancak açıkça güçlüyse üstüne çıkar (eşini yükseltmek takıma zarar).
  const teams = teamsOf(view.rules);
  const top = Math.max(PASS, ...view.bids.map((b) => b ?? PASS));
  const partnerLeads = partners && top > PASS && view.bids.some((b, seat) => b === top && seat !== view.me && teams[seat] === teams[view.me]);
  const margin = partnerLeads ? 2 : 0;
  if (level === "easy") return tricks + partner + (random() - 0.35) * 3.5 >= lowest + margin ? lowest : PASS;
  if (level === "medium" || tricks + partner < lowest - 2.5) return tricks + partner - 0.3 >= lowest + margin ? lowest : PASS;
  const second = SUITS.filter((s) => s !== suit).reduce((a, b) => (countTricks(view.hand, b) > countTricks(view.hand, a) ? b : a));
  const odds = [suit, second].map((s) => trickOdds(view, s, view.me, 300, random));
  const chanceAt = (n: number) => Math.max(...odds.map((o) => atLeast(o, n)));
  // Geçmenin değeri: savunmada birkaç el, üstelik rakip batabilir. Eşlide eş de el getirir: biraz daha cesur.
  const need = partnerLeads ? 0.8 : partners ? 0.55 : 0.62;
  if (chanceAt(lowest) < need) return PASS;
  // Güçlü elde ara sıra atlayarak söyler: rakip ihaleyi ucuza kapamaz, söz elin gücünü ele vermez.
  let safe = lowest;
  while (safe < MAX_BID && chanceAt(safe + 1) >= 0.7) safe++;
  if (safe > lowest && !partnerLeads && random() < 0.4) return lowest + 1 + Math.floor(random() * (safe - lowest));
  return lowest;
}

export function decideBatak(view: BatakView, level: Level, random: () => number): BatakMove {
  if (view.step === "bid") return { type: "bid", bid: bidFor(view, level, random) };
  if (view.step === "trump") {
    if (level !== "hard") return { type: "trump", suit: bestTrump(view.hand).suit };
    const choices = SUITS.map((suit) => ({ suit, tricks: countTricks(view.hand, suit) }))
      .sort((a, b) => b.tricks - a.tricks)
      .slice(0, 2)
      .map(({ suit }) => ({ suit, chance: atLeast(trickOdds(view, suit, view.me, 300, random), view.contract!) }));
    return { type: "trump", suit: choices.reduce((a, b) => (b.chance > a.chance ? b : a)).suit };
  }
  const legal = playableCards(view);
  // Sıra eşin açık elindeyse basit oyuncu o elin gözünden bakar.
  const simple = () => policyCard(view.turn === view.openSeat ? { ...tableOf(view), me: view.turn!, turn: view.turn!, hand: view.openHand } : tableOf(view));
  if (level === "easy") return { type: "play", card: random() < 0.6 ? pickRandom(legal, random) : simple() };
  if (level === "medium") return { type: "play", card: simple() };
  if (view.openSeat !== null) return { type: "play", card: bestWithOpenHand(view, legal, 300, random) };
  return { type: "play", card: bestCard(tableOf(view), legal, utilityOf(view), 300, random) };
}
