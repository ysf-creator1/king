import { CLASSIC_RULES } from "@king/engine";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkerDecider, type BotRequest, type BotResponse } from "./botRunner";
import { botDecision, newSession, type GameSession } from "./session";

/** Worker yerine: mesajı aynı iş parçacığında, gerçek worker gibi `botDecision` ile yanıtlar. */
class FakeWorker {
  onmessage: ((e: MessageEvent<BotResponse>) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  constructor(private readonly mode: "ok" | "error" | "crash" = "ok") {}
  postMessage(req: BotRequest) {
    queueMicrotask(() => {
      if (this.mode === "crash") {
        this.onerror?.({});
        return;
      }
      const data: BotResponse = this.mode === "error" ? { id: req.id, error: "boom" } : { id: req.id, decision: botDecision(structuredClone(req.session)) };
      this.onmessage?.({ data } as MessageEvent<BotResponse>);
    });
  }
}

function session(): GameSession {
  return newSession({
    rules: CLASSIC_RULES,
    seed: 11,
    humanName: "Sen",
    now: 1,
    opponents: [
      { name: "A", kind: "bot", difficulty: "expert" },
      { name: "B", kind: "bot", difficulty: "hard" },
      { name: "C", kind: "bot", difficulty: "medium" },
    ],
  });
}

/** Sıra bir botta olana kadar (seçim) — 0. koltuk insan ve ilk seçen; bu yüzden botlu bir koltuk seçici yapılır. */
function botTurn(): GameSession {
  const s = session();
  return { ...s, state: { ...s.state, selector: 1, turn: 1 } };
}

describe("Worker karar verici", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("Worker yoksa null döner (ana iş parçacığında hesaplanır)", () => {
    vi.stubGlobal("Worker", undefined);
    expect(createWorkerDecider(() => new FakeWorker() as unknown as Worker)).toBeNull();
  });

  it("kararı Worker'dan alır; ana iş parçacığındaki kararla aynıdır", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const decide = createWorkerDecider(() => new FakeWorker() as unknown as Worker)!;
    const s = botTurn();
    await expect(decide(s)).resolves.toEqual(botDecision(s));
  });

  it("Worker hata yanıtı verirse Promise reddedilir", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const decide = createWorkerDecider(() => new FakeWorker("error") as unknown as Worker)!;
    await expect(decide(botTurn())).rejects.toThrow("boom");
  });

  it("Worker çökerse bekleyenler reddedilir, sonrakiler eşzamanlı hesaplanır", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    const decide = createWorkerDecider(() => new FakeWorker("crash") as unknown as Worker)!;
    const s = botTurn();
    await expect(decide(s)).rejects.toThrow();
    expect(decide(s)).toEqual(botDecision(s));
  });
});
