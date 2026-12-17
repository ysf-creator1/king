import { viewFor } from "@king/engine";
import type { ReactNode } from "react";
import { ScreenHeader, formStyles as f } from "../../components/Form";
import { BookIcon, CalculatorIcon, ChartIcon, FriendsIcon, PlayIcon, PuzzleIcon, SettingsIcon, TutorIcon } from "../../components/icons";
import { selectedProfile } from "../../game/ruleProfiles";
import { HUMAN_SEAT } from "../../game/session";
import { useGame, useGameStore } from "../../game/useGame";
import { SECTION_ART } from "../../games/art";
import { gameInfo, type GameId } from "../../games/catalog";
import { format, formatScore, strings } from "../../i18n";
import s from "./Games.module.css";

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
}: {
  game: GameId;
  primary: { title: string; hint: string; onClick(): void };
  /** Yarım oyun varken görünür: yeni oyun ayrı bir adımdır. */
  onNewGame?: (() => void) | undefined;
  onOnline(): void;
  actions: readonly PageAction[];
}) {
  const store = useGameStore();
  const { section } = gameInfo(game);
  return (
    <main className={f.screen}>
      <ScreenHeader title={strings.games[game].name} subtitle={strings.games[game].tagline} onBack={() => store.getState().closeScreen()} />
      <img className={s.banner} src={SECTION_ART[section]} alt="" />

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

/** Seçili oyunun sayfası. Menüde yalnız hazır oyunlar açılabildiği için bugün hep King. */
export function GamePage() {
  return <KingPage />;
}
