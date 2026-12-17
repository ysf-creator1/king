import { GameEmblem } from "../../components/GameEmblem";
import { ScreenHeader, formStyles as f } from "../../components/Form";
import { ChevronIcon } from "../../components/icons";
import { useGame, useGameStore } from "../../game/useGame";
import { gamesOf, type GameInfo } from "../../games/catalog";
import { format, strings } from "../../i18n";
import s from "./Games.module.css";

const t = strings.gameMenu;

export function playersText({ players: [min, max] }: GameInfo): string {
  return min === max ? format(t.players, { n: min }) : format(t.playerRange, { min, max });
}

/** Bölüm: oynanabilen oyunlar büyük kutularda, hazırlananlar altta soluk ve "Yakında". */
export function SectionScreen() {
  const store = useGameStore();
  const section = useGame((st) => st.sectionId);
  const { ready, soon } = gamesOf(section);
  return (
    <main className={f.screen}>
      <ScreenHeader title={strings.sections[section]} onBack={() => store.getState().closeScreen()} />

      {ready.map((game) => (
        <button key={game.id} type="button" className={s.game} data-section={section} onClick={() => store.getState().openGame(game.id)}>
          <GameEmblem game={game.id} />
          <span className={s.gameText}>
            <span className={s.gameName}>{strings.games[game.id].name}</span>
            <span className={s.gameHint}>{strings.games[game.id].tagline}</span>
          </span>
          <ChevronIcon size={24} />
        </button>
      ))}

      {soon.length > 0 && (
        <>
          <h2 className={s.soonTitle}>{strings.app.comingSoon}</h2>
          <ul className={s.soonList}>
            {soon.map((game) => (
              <li key={game.id} className={s.soon}>
                <GameEmblem game={game.id} />
                <span className={s.soonName}>{strings.games[game.id].name}</span>
                <span className={s.soonHint}>{playersText(game)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
