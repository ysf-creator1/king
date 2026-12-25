#!/usr/bin/env node
/**
 * Yeni oyunun iskeleti: bütün kayıt noktaları tek komutla bağlanır, oyun ilk dakikadan derlenir ve testten geçer.
 *
 *   npm run yeni-oyun -- perisan "Perişan" tas 4        # kimlik, menüdeki ad, bölüm (kart | tas | tahta | kelime), kişi (4 ya da 2-4)
 *
 * Yazdıkları (hepsi yeni dosya, ortak dosyalara yalnız `// yeni-oyun:` işaretinin önüne birer satır):
 * - packages/games/src/<klasör>/{view,game,ai}.ts  çalışan yer tutucu oyun: sırayla "Bitir", sonra el biter
 * - packages/games/test/<klasör>.test.ts           ortak sınamalar (oyun biter, görüş sızdırmaz)
 * - apps/web/src/screens/tables/<klasör>/<Ad>Board.tsx  tahta (ayrı dosyada iner, lazyPart.tsx)
 * - docs/kurallar/<klasör>.md
 * - kayıtlar: GAME_MODULES, GAME_KINDS, katalog (ready: false, menüde "Yakında"), tahta kaydı, simge,
 *   metinler (tr.ts), kısa test (`npm run hizli -- <klasör>`)
 *
 * Sonra: kurallar view/game/ai.ts'e, ekran tahtaya yazılır; oyun hazır olunca katalogda `ready: true` ve
 * `apps/web/e2e/tableGames.ts`'e bir satır (komut sonunda liste yazılır).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [id, name, sectionArg, playersArg = "4"] = process.argv.slice(2);
const SECTIONS = { kart: "cards", tas: "tiles", "taş": "tiles", tahta: "board", kelime: "words" };
const section = SECTIONS[sectionArg?.toLocaleLowerCase("tr")];

if (!id || !name || !section || !/^[a-z][a-zA-Z0-9]*$/.test(id) || !/^(\d)(-(\d))?$/.test(playersArg)) {
  console.error('Kullanım: npm run yeni-oyun -- <kimlik> "<Ad>" <kart|tas|tahta|kelime> [kişi: 4 ya da 2-4]\n  kimlik küçük harfle başlar, Türkçe harf yok (ör. perisan, cifteKale)');
  process.exit(1);
}
const [, lo, , hi] = playersArg.match(/^(\d)(-(\d))?$/);
const min = Number(lo);
const max = Number(hi ?? lo);
const dir = id.toLowerCase();
const Pascal = id[0].toUpperCase() + id.slice(1);
const seats = [max, ...Array.from({ length: max - min }, (_, i) => min + i)];

const path = (p) => join(root, p);
const files = {
  view: `packages/games/src/${dir}/view.ts`,
  game: `packages/games/src/${dir}/game.ts`,
  ai: `packages/games/src/${dir}/ai.ts`,
  test: `packages/games/test/${dir}.test.ts`,
  board: `apps/web/src/screens/tables/${dir}/${Pascal}Board.tsx`,
  rules: `docs/kurallar/${dir}.md`,
};
const catalogText = readFileSync(path("apps/web/src/games/catalog.ts"), "utf8");
if (catalogText.includes(`"${id}"`) || Object.values(files).some((f) => existsSync(path(f)))) {
  console.error(`"${id}" zaten var (katalogda ya da dosyası duruyor).`);
  process.exit(1);
}

// ---------- yeni dosyalar ----------

const write = (file, text) => {
  mkdirSync(dirname(path(file)), { recursive: true });
  writeFileSync(path(file), text);
};

write(
  files.view,
  `/** ${name}: görüş, hamleler ve masa ayarları (docs/kurallar/${dir}.md). Yer tutucu: kurallar yazılınca değişir. */
import { isRecord, type BaseView, type RuleField } from "../core.js";

export interface ${Pascal}Rules {
  /** Kaç el oynanır. */
  readonly rounds: number;
}

export const ${id.toUpperCase()}_FIELDS: readonly RuleField<${Pascal}Rules>[] = [{ key: "rounds", kind: "choice", options: [1, 3, 5], fallback: 3 }];

export type ${Pascal}Move = { readonly type: "end" };

/** Oyuncunun gördüğü: başkasının eli, deste ve rastgelelik durumu burada OLMAZ. */
export interface ${Pascal}View extends BaseView<${Pascal}Rules> {
  /** Bu elde "Bitir" diyenler. */
  readonly done: readonly number[];
}

export function parse${Pascal}Move(raw: unknown): ${Pascal}Move | null {
  return isRecord(raw) && raw.type === "end" ? { type: "end" } : null;
}
`,
);

write(
  files.ai,
  `/** ${name} yapay zekâsı: yalnız görüşe bakar (game.ts'i içeri alamaz). */
import type { Level } from "../core.js";
import type { ${Pascal}Move, ${Pascal}View } from "./view.js";

export function decide${Pascal}(_view: ${Pascal}View, _level: Level, _random: () => number): ${Pascal}Move {
  return { type: "end" };
}
`,
);

write(
  files.game,
  `/** ${name} motoru (docs/kurallar/${dir}.md). Yer tutucu: herkes sırayla "Bitir" der, eli rastgele biri alır. */
import { IllegalMove, clone, emit, leaders, randomInt, type GameEvent, type GameModule, type Phase, type RoundResult } from "../core.js";
import { decide${Pascal} } from "./ai.js";
import { ${id.toUpperCase()}_FIELDS, parse${Pascal}Move, type ${Pascal}Move, type ${Pascal}Rules, type ${Pascal}View } from "./view.js";

export interface ${Pascal}State {
  readonly rules: ${Pascal}Rules;
  readonly players: number;
  rng: number;
  phase: Phase;
  round: number;
  scores: number[];
  dealer: number;
  turn: number;
  done: number[];
  result: RoundResult | null;
  winners: number[] | null;
  events: GameEvent[];
  eventId: number;
}

function deal(state: ${Pascal}State): void {
  state.done = [];
  state.result = null;
  state.phase = "play";
  state.turn = (state.dealer + 1) % state.players;
  emit(state, "deal", state.dealer);
}

function create(rules: ${Pascal}Rules, players: number, seed: number): ${Pascal}State {
  const state: ${Pascal}State = { rules, players, rng: seed >>> 0, phase: "play", round: 0, scores: Array.from({ length: players }, () => 0), dealer: 0, turn: 0, done: [], result: null, winners: null, events: [], eventId: 0 };
  state.dealer = randomInt(state, players);
  deal(state);
  return state;
}

function apply(input: ${Pascal}State, seat: number, move: ${Pascal}Move): ${Pascal}State {
  if (input.phase !== "play" || input.turn !== seat) throw new IllegalMove("turn");
  if (move.type !== "end") throw new IllegalMove("move");
  const state = clone(input);
  state.done.push(seat);
  emit(state, "end", seat);
  if (state.done.length < state.players) {
    state.turn = (seat + 1) % state.players;
    return state;
  }
  const winner = randomInt(state, state.players);
  state.scores[winner]!++;
  state.result = { deltas: state.scores.map((_, s) => (s === winner ? 1 : 0)), winner, notes: [] };
  state.phase = state.round + 1 >= state.rules.rounds ? "over" : "roundOver";
  if (state.phase === "over") state.winners = leaders(state.scores);
  emit(state, "finish", winner);
  return state;
}

function viewFor(state: ${Pascal}State, seat: number): ${Pascal}View {
  return {
    me: seat,
    players: state.players,
    phase: state.phase,
    turn: state.phase === "play" ? state.turn : null,
    round: state.round,
    scores: state.scores,
    rules: state.rules,
    events: state.events,
    result: state.result,
    winners: state.winners,
    done: state.done,
  };
}

export const ${id}Game: GameModule<${Pascal}State, ${Pascal}View, ${Pascal}Move, ${Pascal}Rules> = {
  id: "${id}",
  seats: ${JSON.stringify(seats).replaceAll(",", ", ")},
  fields: ${id.toUpperCase()}_FIELDS,
  create,
  acting: (state) => (state.phase === "play" ? [state.turn] : []),
  apply,
  next(input) {
    if (input.phase !== "roundOver") throw new IllegalMove("phase");
    const state = clone(input);
    state.round++;
    state.dealer = (state.dealer + 1) % state.players;
    deal(state);
    return state;
  },
  phase: (state) => state.phase,
  viewFor,
  parseMove: parse${Pascal}Move,
  decide: decide${Pascal},
};
`,
);

write(
  files.test,
  `import { describe, expect, it } from "vitest";
import { LEVELS, defaultRules } from "../src/core";
import { ${id}Game } from "../src/${dir}/game";
import { ${id.toUpperCase()}_FIELDS, type ${Pascal}Rules } from "../src/${dir}/view";
import { expectNoLeak, playOut } from "./harness";

const RULES = defaultRules<${Pascal}Rules>(${id.toUpperCase()}_FIELDS);

describe("${name.toLocaleLowerCase("tr")}", () => {
  it("botlarla her kişi sayısında ve her seviyede oyun biter", () => {
    for (const players of ${id}Game.seats) {
      for (const level of LEVELS) {
        for (let seed = 1; seed <= 20; seed++) {
          const { view } = playOut(${id}Game, { rules: RULES, players, seed, levels: [level] });
          expect(view.phase).toBe("over");
          expect(view.winners?.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("görüş başkasının gizli bilgisini taşımaz", () => {
    const state = ${id}Game.create(RULES, ${max}, 7);
    // Kurallar yazılınca: başkasının eli ve deste de burada karıştırılır.
    expectNoLeak(${id}Game, state, (copy) => {
      copy.rng ^= 0xffff;
    });
  });

  it("bozuk hamle okunmaz", () => {
    expect(${id}Game.parseMove({ type: "end" })).toEqual({ type: "end" });
    expect(${id}Game.parseMove({ type: "nope" })).toBeNull();
    expect(${id}Game.parseMove(null)).toBeNull();
  });
});
`,
);

write(
  files.board,
  `import type { ${Pascal}Move, ${Pascal}View } from "@king/games";
import { strings } from "../../../i18n";
import { ChoiceBox } from "../cards/Choices";
import c from "../cards/Cards.module.css";
import { MeChip, Plate } from "../Plate";
import type { BoardProps } from "../types";

const t = strings.${id};

/** ${name} masası. Yer tutucu: sıra bendeyse "Bitir". Ortak çerçeve (üst çubuk, özet, menü) ModuleTable'da. */
export function ${Pascal}Board({ view, seats, canAct, act }: BoardProps<${Pascal}View, ${Pascal}Move>) {
  return (
    <>
      {/* Rakipler ortak plakada (ad, puan, sıra çerçevesi, süre); kendi yerim küçük hap. */}
      {Array.from({ length: view.players }, (_, seat) => seat)
        .filter((seat) => seat !== view.me)
        .map((seat) => (
          <Plate key={seat} view={view} seats={seats} seat={seat} score={view.scores[seat]!} />
        ))}
      <ChoiceBox title={t.title}>
        <p>{canAct ? t.yourTurn : (seats.names[view.turn ?? 0] ?? "")}</p>
        <button type="button" className={c.choice} disabled={!canAct} onClick={() => act({ type: "end" })}>
          {t.end}
        </button>
      </ChoiceBox>
      <MeChip view={view} seats={seats} label={seats.names[view.me]!}>
        {view.scores[view.me]}
      </MeChip>
    </>
  );
}
`,
);

write(
  files.rules,
  `# ${name}

Kişi: ${min === max ? min : `${min}–${max}`}. Bölüm: ${sectionArg}.

## Amaç

(yazılacak)

## Oynamak

(yazılacak)

## Puan

(yazılacak)

## Masa ayarları

- Kaç el: 1, 3, 5 (varsayılan 3)
`,
);

// ---------- kayıtlar: işaretin önüne ----------

function insert(file, marker, text) {
  const full = path(file);
  const source = readFileSync(full, "utf8");
  const at = source.indexOf(marker);
  if (at < 0) throw new Error(`${file}: "${marker}" işareti yok`);
  const lineStart = source.lastIndexOf("\n", at) + 1;
  writeFileSync(full, source.slice(0, lineStart) + text + source.slice(lineStart));
}

insert(
  "packages/games/src/index.ts",
  "// yeni-oyun: dışa aktarım",
  `export * from "./${dir}/view.js";\nexport { ${id}Game, type ${Pascal}State } from "./${dir}/game.js";\n`,
);
insert("packages/games/src/index.ts", "// yeni-oyun: içe aktarım", `import { ${id}Game } from "./${dir}/game.js";\n`);
insert("packages/games/src/index.ts", "// yeni-oyun: modül", `  ${id}: ${id}Game,\n`);

{
  const file = path("packages/protocol/src/lobby.ts");
  const source = readFileSync(file, "utf8");
  const next = source.replace(/(export const GAME_KINDS = \[[^\]]*)\] as const;/, `$1, "${id}"] as const;`);
  if (next === source) throw new Error("lobby.ts: GAME_KINDS bulunamadı");
  writeFileSync(file, next);
}

insert("apps/web/src/games/catalog.ts", "// yeni-oyun: kimlik", `  "${id}",\n`);
insert("apps/web/src/games/catalog.ts", "// yeni-oyun: katalog", `  { id: "${id}", section: "${section}", ready: false, players: [${min}, ${max}] },\n`);

{
  const file = path("apps/web/src/screens/tables/registry.tsx");
  const source = readFileSync(file, "utf8");
  writeFileSync(file, source.replace(/^/, `import type { ${Pascal}View } from "@king/games";\n`));
}
insert("apps/web/src/screens/tables/registry.tsx", "// yeni-oyun: dosya", `const ${dir}Files = loader(() => import("./${dir}/${Pascal}Board"));\n`);
insert(
  "apps/web/src/screens/tables/registry.tsx",
  "// yeni-oyun: ekran",
  `  ${id}: ui<${Pascal}View>({\n    load: ${dir}Files,\n    Board: lazyPart(${dir}Files, (m) => m.${Pascal}Board),\n    subtitle: (view) => format(t.roundOf, { n: view.round + 1, total: view.rules.rounds }),\n  }),\n`,
);

const emblem = {
  cards: `<CardEmblem rank="${name[0].toLocaleUpperCase("tr")}" suit="H" />`,
  tiles: `<TileEmblem number="${name[0].toLocaleUpperCase("tr")}" tone="red" />`,
  board: `<BoardEmblem>{die(14, 14, [[10, 10]])}</BoardEmblem>`,
  words: `<TileEmblem number="${name[0].toLocaleUpperCase("tr")}" tone="blue" />`,
}[section];
insert("apps/web/src/components/GameEmblem.tsx", "// yeni-oyun: simge", `  ${id}: ${emblem},\n`);

const q = (s) => JSON.stringify(s);
insert("apps/web/src/i18n/tr.ts", "// yeni-oyun: games", `    ${id}: { name: ${q(name)}, tagline: "Yakında" },\n`);
insert(
  "apps/web/src/i18n/tr.ts",
  "// yeni-oyun: bölüm",
  `  ${id}: {\n    title: ${q(name)},\n    yourTurn: "Sıra sende",\n    end: "Bitir",\n  },\n`,
);
insert(
  "apps/web/src/i18n/tr.ts",
  "// yeni-oyun: gameFields",
  `    ${id}: {\n      rounds: { name: "Kaç el", hint: "Sonunda en çok puanı olan kazanır", option: "{n} el" },\n    },\n`,
);
insert(
  "apps/web/src/i18n/tr.ts",
  "// yeni-oyun: gameRules",
  `    ${id}: [\n      {\n        title: "Amaç",\n        lines: ["Kurallar yazılacak (docs/kurallar/${dir}.md)."],\n      },\n    ],\n`,
);

insert("scripts/oyun-surumu.mjs", "// yeni-oyun: klasör", `  ${id}: "${dir}",\n`);
insert("scripts/hizli.mjs", "// yeni-oyun: kısa test", `  ${dir}: { tests: [${q(files.test)}, ...COMMON_TABLE], grep: ${q(name)} },\n`);

console.log(`${name} iskeleti kuruldu. Yeni dosyalar:\n${Object.values(files).map((f) => "  " + f).join("\n")}

Sıradaki adımlar:
  1. Kurallar: ${files.rules} → ${files.view}, ${files.game}, ${files.ai}; testler ${files.test}
  2. Ekran: ${files.board} (metinler tr.ts → "${id}" bölümü)
  3. Deneme: npm run hizli -- ${dir} --masasiz
  4. Hazır olunca: catalog.ts → ready: true, apps/web/e2e/tableGames.ts → listeye satır (step), npm run hizli -- ${dir}
  5. Yayından önce tam takım: npm run check && npm run test:e2e`);
