import { viewFor } from "@king/engine";
import { useEffect, useState, type ReactNode } from "react";
import { ScreenHeader, formStyles as f } from "../../components/Form";
import { Sheet } from "../../components/Sheet";
import { PLAY_LEVELS, type ModuleId } from "@king/games";
import { BookIcon, CalculatorIcon, ChartIcon, FriendsIcon, PlayIcon, PuzzleIcon, SettingsIcon, TutorIcon } from "../../components/icons";
import { selectedProfile } from "../../game/ruleProfiles";
import { HUMAN_SEAT } from "../../game/session";
import { useGame, useGameStore } from "../../game/useGame";
import { SECTION_ART } from "../../games/art";
import { gameInfo, type GameId } from "../../games/catalog";
import { format, formatScore, strings } from "../../i18n";
import { HUMAN, isModuleId, moduleOf } from "../../tables/store";
import { useTables, useTablesStore } from "../../tables/useTables";
import ts from "../table/Table.module.css";
import s from "./Games.module.css";
import { preloadGame } from "../tables/registry";
import { QuickFields, hasTypeField, playSummary } from "../tables/GameSettings";
import { RankRow } from "../progress/ProgressSheet";

const t = strings.gameMenu;

interface PageAction {
  readonly title: string;
  readonly icon: ReactNode;
  onClick(): void;
}

/**
 * Oyun sayfası: bütün oyunlarda aynı yerleşim (docs/OYUNHANE.md). Tek ana düğme (Oyna ya da Devam
 * et), altında arkadaşlarla oyna, sonra Kurallar, Masa ayarları ve oyunun kendi araçları.
 */
function GamePageLayout({
  game,
  primary,
  onNewGame,
  onOnline,
  actions,
  quick,
}: {
  game: GameId;
  primary: { title: string; hint: string; onClick(): void };
  /** Yarım oyun varken görünür: yeni oyun ayrı bir adımdır. */
  onNewGame?: (() => void) | undefined;
  onOnline(): void;
  actions: readonly PageAction[];
  /** Oyuna girmeden seçilen ayarlar (ör. kaç kelime). */
  quick?: ReactNode;
}) {
  const store = useGameStore();
  const { section } = gameInfo(game);
  return (
    <main className={f.screen}>
      <ScreenHeader title={strings.games[game].name} subtitle={strings.games[game].tagline} onBack={() => store.getState().closeScreen()} />
      <img className={s.banner} src={SECTION_ART[section]} alt="" />

      {quick && <ul className={f.list}>{quick}</ul>}
      <button type="button" className={s.play} onClick={primary.onClick}>
        <PlayIcon size={28} />
        <span className={s.playText}>
          <span className={s.playTitle}>{primary.title}</span>
          <span className={s.playHint}>{primary.hint}</span>
        </span>
      </button>
      {onNewGame && (
        <button type="button" className={s.second} onClick={onNewGame}>
          {t.newGame}
        </button>
      )}
      <button type="button" className={s.second} onClick={onOnline}>
        <FriendsIcon size={24} />
        {t.online}
      </button>
      <RankRow game={game} />

      <div className={s.actions}>
        {actions.map((action) => (
          <button key={action.title} type="button" className={s.action} onClick={action.onClick}>
            {action.icon}
            {action.title}
          </button>
        ))}
      </div>
    </main>
  );
}

function KingPage() {
  const store = useGameStore();
  const saved = useGame((st) => st.saved);
  const levels = useGame((st) => st.levels);
  const profiles = useGame((st) => st.ruleProfiles);
  const { openScreen, openTraining, continueGame, startGame } = store.getState();
  const level = levels.every((l) => l === levels[0]) ? strings.difficulty[levels[0]] : t.mixedLevel;

  const view = saved === null ? null : viewFor(saved.state, HUMAN_SEAT);
  const primary =
    view === null
      ? {
          title: t.play,
          hint: format(t.playHint, { level }),
          onClick: () => startGame({ selectionMode: selectedProfile(profiles, strings.rules.classicName).rules.selectionMode, levels }),
        }
      : {
          title: strings.menu.continueTitle,
          hint: format(t.resumeHint, { hand: view.handIndex + 1, total: view.totalHands, score: formatScore(view.totals[HUMAN_SEAT]) }),
          onClick: continueGame,
        };

  return (
    <GamePageLayout
      game="king"
      primary={primary}
      onNewGame={view === null ? undefined : () => openScreen("newGame")}
      onOnline={() => openScreen("online")}
      actions={[
        { title: t.rules, icon: <BookIcon />, onClick: () => openScreen("lessons") },
        { title: t.tableSettings, icon: <SettingsIcon />, onClick: () => openScreen("newGame") },
        { title: t.tutor, icon: <TutorIcon />, onClick: openTraining },
        { title: t.scorekeeper, icon: <CalculatorIcon />, onClick: () => openScreen("calc") },
        { title: t.puzzles, icon: <PuzzleIcon />, onClick: () => openScreen("puzzles") },
        { title: t.stats, icon: <ChartIcon />, onClick: () => openScreen("stats") },
      ]}
    />
  );
}

/** King dışındaki oyunlar: hepsi aynı sayfa. */
function ModulePage({ game }: { game: ModuleId }) {
  const store = useGameStore();
  const tables = useTablesStore();
  const saved = useTables((st) => st.saved[game] ?? null);
  const options = useTables((st) => st.options[game]);
  const { level } = options;
  const [confirm, setConfirm] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const { openScreen, openRules } = store.getState();
  // Tahta ayrı dosyada; sayfa açıkken yüklenir, "Oyna"ya basınca beklemeden çizilir.
  useEffect(() => preloadGame(game), [game]);
  const start = () => {
    tables.getState().start(game);
    openScreen("play");
  };
  const view = saved === null ? null : moduleOf(game).viewFor(saved.state, HUMAN);
  const primary =
    view === null
      ? { title: t.play, hint: playSummary(game, options) ?? format(t.playHint, { level: gameInfo(game).chance ? t.chanceGame : strings.difficulty[level] }), onClick: start }
      : {
          title: strings.menu.continueTitle,
          hint: format(strings.tables.resumeHint, { n: view.round + 1, score: view.scores[HUMAN]! }),
          onClick: () => openScreen("play"),
        };
  return (
    <>
      <GamePageLayout
        game={game}
        quick={(hasTypeField(game) ? view === null : moduleOf(game).fields.some((x) => x.kind === "choice" && x.quick)) && <QuickFields game={game} />}
        primary={primary}
        onNewGame={view === null ? undefined : () => setConfirm(true)}
        onOnline={() => openScreen("online")}
        actions={[
          { title: t.rules, icon: <BookIcon />, onClick: () => openRules(game) },
          { title: t.tableSettings, icon: <SettingsIcon />, onClick: () => openScreen("gameSettings") },
          { title: t.stats, icon: <ChartIcon />, onClick: () => setStatsOpen(true) },
        ]}
      />
      {statsOpen && <ModuleStats game={game} onClose={() => setStatsOpen(false)} />}
      {confirm && (
        <Sheet fixed title={t.newGame} subtitle={strings.newGame.replaceWarning} onClose={() => setConfirm(false)}>
          {/* Yarım oyun varken tür burada seçilir: sayfadaki seçim süren oyunun türü sanılmasın. */}
          {hasTypeField(game) && (
            <ul className={f.list}>
              <QuickFields game={game} />
            </ul>
          )}
          <div className={ts.buttonRow}>
            <button type="button" className={ts.secondary} onClick={() => setConfirm(false)}>
              {strings.tableMenu.cancel}
            </button>
            <button type="button" className={ts.primary} onClick={start}>
              {strings.tables.startNew}
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}

/** King dışındaki oyunların istatistiği: bilgisayara karşı biten maçlar, seviyeye göre. */
function ModuleStats({ game, onClose }: { game: ModuleId; onClose(): void }) {
  const tables = useTablesStore();
  const all = useTables((st) => st.results);
  const results = all.filter((r) => r.game === game);
  const [reset, setReset] = useState(false);
  const won = results.filter((r) => r.won).length;
  const abandoned = results.filter((r) => r.abandoned).length;
  let streak = 0;
  let best = 0;
  for (const r of results) {
    streak = r.won ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  const st = strings.stats;
  return (
    <Sheet fixed title={st.title} subtitle={st.subtitle} onClose={onClose}>
      {results.length === 0 ? (
        <p className={s.statsEmpty}>{st.empty}</p>
      ) : (
        <>
          <p className={s.statsLine}>{format(st.moduleSummary, { played: results.length, won, rate: Math.round((100 * won) / results.length) })}</p>
          {abandoned > 0 && <p className={s.statsLine}>{format(st.moduleAbandoned, { n: abandoned })}</p>}
          <p className={s.statsLine}>{format(st.moduleStreak, { best, now: streak })}</p>
          <table className={ts.scoreTable}>
            <caption className={s.statsCaption}>{st.byLevelModule}</caption>
            <tbody>
              {PLAY_LEVELS.map((level) => {
                const mine = results.filter((r) => r.level === level);
                return mine.length === 0 ? null : (
                  <tr key={level}>
                    <th scope="row">{strings.difficulty[level]}</th>
                    <td>{format(st.moduleLevelRow, { won: mine.filter((r) => r.won).length, played: mine.length })}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {reset ? (
            <div className={ts.buttonRow}>
              <button type="button" className={ts.secondary} onClick={() => setReset(false)}>
                {strings.tableMenu.cancel}
              </button>
              <button
                type="button"
                className={ts.primary}
                onClick={() => {
                  tables.getState().clearResults(game);
                  setReset(false);
                }}
              >
                {st.reset}
              </button>
            </div>
          ) : (
            <button type="button" className={ts.secondary} onClick={() => setReset(true)}>
              {st.reset}
            </button>
          )}
        </>
      )}
    </Sheet>
  );
}

/** Seçili oyunun sayfası. */
export function GamePage() {
  const game = useGame((st) => st.gameId);
  return isModuleId(game) ? <ModulePage key={game} game={game} /> : <KingPage />;
}
