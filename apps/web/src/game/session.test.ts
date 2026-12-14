import { easyPolicy } from "@king/ai";
import { CLASSIC_RULES, createRandom, expectedTotal, legalCards, legalContracts, viewFor, type Action } from "@king/engine";
import { describe, expect, it } from "vitest";
import {
  HUMAN_SEAT,
  actingSeat,
  applyAction,
  applyBotDecision,
  botDecision,
  isGameSession,
  newSession,
  type GameSession,
} from "./session";

const OPPONENTS = [
  { name: "Ayşe", kind: "bot", difficulty: "easy" },
  { name: "Mert", kind: "bot", difficulty: "easy" },
  { name: "Zeynep", kind: "bot", difficulty: "easy" },
] as const;

function start(seed: number, selectionMode: "secmeli" | "naturel" = "secmeli"): GameSession {
  return newSession({ rules: { ...CLASSIC_RULES, selectionMode }, seed, opponents: OPPONENTS, humanName: "Sen", now: 1 });
}

/** İnsanın hamlesini de Kolay politikayla seçer (yalnız kendi görüşüyle). */
function humanAction(session: GameSession, rng: () => number): Action {
  const { state } = session;
  if (state.phase === "handComplete") return { type: "nextHand" };
  const view = viewFor(state, HUMAN_SEAT);
  if (state.phase === "select") {
    const c = easyPolicy.chooseContract(view, legalContracts(state, HUMAN_SEAT), rng);
    return { type: "selectContract", seat: HUMAN_SEAT, contract: c.contract, trump: c.trump };
  }
  return { type: "playCard", seat: HUMAN_SEAT, card: easyPolicy.chooseCard(view, legalCards(state, HUMAN_SEAT), rng) };
}

/** Bir adım: sıra bottaysa bot, değilse insan. */
function step(session: GameSession, rng: () => number): GameSession {
  const decision = botDecision(session);
  if (decision) return applyBotDecision(session, decision, 2).session;
  return applyAction(session, humanAction(session, rng), 2).session;
}

function playToEnd(session: GameSession, rng: () => number): GameSession {
  let s = session;
  for (let i = 0; i < 5000 && s.state.phase !== "gameOver"; i++) s = step(s, rng);
  return s;
}

describe("oturum", () => {
  it.each(["secmeli", "naturel"] as const)("%s: baştan sona 20 el oynanır, toplam 0", (mode) => {
    for (let seed = 1; seed <= 20; seed++) {
      const end = playToEnd(start(seed, mode), createRandom(seed));
      expect(end.state.phase).toBe("gameOver");
      expect(end.state.history).toHaveLength(20);
      expect(end.state.totals.reduce((a, b) => a + b, 0)).toBe(expectedTotal(end.state.rules, end.state.history));
      expect(expectedTotal(end.state.rules, end.state.history)).toBe(0);
    }
  });

  it("bot, insanın sırasında karar vermez", () => {
    let s = start(3);
    for (let i = 0; i < 400; i++) {
      const seat = actingSeat(s.state);
      if (seat === HUMAN_SEAT && s.state.currentTrick.plays.length > 0) {
        expect(botDecision(s)).toBeNull();
      }
      s = step(s, createRandom(i));
      if (s.state.phase === "gameOver") break;
    }
  });

  it("bot kararı saftır: aynı oturum aynı kararı verir", () => {
    const s = start(11);
    const a = botDecision(s);
    const b = botDecision(JSON.parse(JSON.stringify(s)) as GameSession);
    expect(b).toEqual(a);
  });

  it("kaydet / devam: JSON'a yazılıp okunan oturum aynı şekilde sürer", () => {
    const rngA = createRandom(99);
    let s = start(7);
    for (let i = 0; i < 300; i++) s = step(s, rngA);
    const restored = JSON.parse(JSON.stringify(s)) as unknown;
    expect(isGameSession(restored)).toBe(true);

    // Aynı insan hamleleri: iki kopyayı aynı rng ile sona kadar oynat.
    const endA = playToEnd(s, createRandom(5));
    const endB = playToEnd(restored as GameSession, createRandom(5));
    expect(endB.state).toEqual(endA.state);
  });

  it("bozuk ya da eski kayıtları reddeder", () => {
    expect(isGameSession(null)).toBe(false);
    expect(isGameSession({ version: 0 })).toBe(false);
    const s = start(1);
    expect(isGameSession({ ...s, version: 2 })).toBe(false);
    expect(isGameSession({ ...s, state: { ...s.state, rules: { ...s.state.rules, direction: "x" } } })).toBe(false);
  });
});
