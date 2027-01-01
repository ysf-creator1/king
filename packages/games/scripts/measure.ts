/**
 * Seviye gücü ölçümü: `npm run measure -w @king/games -- okey 400 hard easy [kural=değer ...]`
 * Koltuklar iki seviye arasında dönüşümlü; el başına kazanma, ortalama puan farkı ve karar süresi yazılır.
 */
import { createRandom } from "@king/engine";
import { GAME_MODULES, decideAt, defaultRules, type GameModule, type PlayLevel, type Rules } from "../src/index.js";

const [id = "okey", countText = "200", a = "hard", b = "easy", ...options] = process.argv.slice(2);
const module = GAME_MODULES[id as keyof typeof GAME_MODULES] as unknown as GameModule<unknown, never, unknown, Rules>;
const overrides = Object.fromEntries(options.filter((o) => o.includes("=")).map((o) => {
  const [k, v] = o.split("=") as [string, string];
  return [k, v === "true" ? true : v === "false" ? false : Number.isNaN(Number(v)) ? v : Number(v)];
}));
const players = Number(overrides.players ?? module.seats[0]);
delete overrides.players;
const rules = { ...defaultRules<Rules>(module.fields), ...overrides };
const random = createRandom(2024);
const wins = [0, 0];
const points = [0, 0];
const seats = [0, 0];
const time = [0, 0];
const moves = [0, 0];
let slowest = 0;
let undecided = 0;
for (let game = 0; game < Number(countText); game++) {
  const levelOf = (seat: number) => (seat + game) % 2;
  let state = module.create(rules, players, Math.floor(random() * 2 ** 31));
  while (module.phase(state) === "play") {
    const seat = module.acting(state)[0]!;
    const side = levelOf(seat);
    const t0 = performance.now();
    const move = decideAt(module, module.viewFor(state, seat) as never, [a, b][side] as PlayLevel, random);
    const ms = performance.now() - t0;
    slowest = Math.max(slowest, ms);
    time[side]! += ms;
    moves[side]!++;
    state = module.apply(state, seat, move);
  }
  const view = module.viewFor(state, 0) as unknown as { result: { deltas: number[]; winner: number | null } | null; winners: number[] | null };
  const deltas = view.result?.deltas ?? [];
  deltas.forEach((d, seat) => {
    points[levelOf(seat)]! += d;
    seats[levelOf(seat)]!++;
  });
  const winner = view.result?.winner ?? null;
  if (winner === null) undecided++;
  else wins[levelOf(winner)]!++;
}
const line = (side: number) => `${[a, b][side]}: ${wins[side]} el, ortalama ${(points[side]! / Math.max(1, seats[side]!)).toFixed(2)} puan, karar ${(time[side]! / Math.max(1, moves[side]!)).toFixed(1)} ms`;
console.log(`${id} ${JSON.stringify(rules)}\n${line(0)}\n${line(1)}\nsonuçsuz ${undecided}, en uzun karar ${slowest.toFixed(0)} ms`);
