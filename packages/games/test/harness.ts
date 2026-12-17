/** Her oyunun geçtiği ortak sınamalar: oyun biter, görüş sızdırmaz, hamleler düz JSON ve ayrıştırılabilir. */
import { createRandom } from "@king/engine";
import { expect } from "vitest";
import type { BaseView, GameModule, Level } from "../src/core";

type Any = GameModule<any, any, any, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export interface PlayOptions {
  readonly rules: unknown;
  readonly players: number;
  readonly seed: number;
  readonly levels: readonly Level[];
  /** Oyun bu kadar adımda bitmeli. */
  readonly maxSteps?: number;
  /** Her durumda çağrılır (değişmezler). */
  readonly check?: (state: any) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
  /** Bu kadar elden sonra dur (null: oyun bitene dek). */
  readonly rounds?: number;
}

/** Botlarla sonuna kadar oynar; son durumu döner. */
export function playOut(module: Any, options: PlayOptions): { state: any; view: BaseView } { // eslint-disable-line @typescript-eslint/no-explicit-any
  const random = createRandom(options.seed ^ 0x5bd1e995);
  let state = module.create(options.rules, options.players, options.seed);
  const max = options.maxSteps ?? 20_000;
  for (let step = 0; step < max; step++) {
    options.check?.(state);
    const phase = module.phase(state);
    if (phase === "over") return { state, view: module.viewFor(state, 0) };
    if (phase === "roundOver") {
      if (options.rounds !== undefined && module.viewFor(state, 0).round + 1 >= options.rounds) return { state, view: module.viewFor(state, 0) };
      state = module.next(state);
      continue;
    }
    const acting = module.acting(state);
    expect(acting.length).toBeGreaterThan(0);
    const seat = acting[0]!;
    const before = JSON.stringify(state);
    const move = module.decide(module.viewFor(state, seat), options.levels[seat % options.levels.length]!, random);
    expect(module.parseMove(JSON.parse(JSON.stringify(move)))).toEqual(move);
    const next = module.apply(state, seat, move);
    expect(JSON.stringify(state)).toBe(before); // girdi değişmez
    state = next;
  }
  throw new Error("Oyun bitmedi");
}

/**
 * Görüş sızıntısı: `hide(state, seat)` o oyuncunun görmemesi gereken her şeyi değiştirir (kapalı
 * taşları yer değiştirir, rastgelelik durumunu bozar). Görüş bir bayt bile değişmemeli.
 */
export function expectNoLeak(module: Any, state: any, hide: (copy: any, seat: number) => void): void { // eslint-disable-line @typescript-eslint/no-explicit-any
  const players = module.viewFor(state, 0).players;
  for (let seat = 0; seat < players; seat++) {
    const copy = JSON.parse(JSON.stringify(state));
    hide(copy, seat);
    expect(module.viewFor(copy, seat)).toEqual(module.viewFor(state, seat));
  }
}
