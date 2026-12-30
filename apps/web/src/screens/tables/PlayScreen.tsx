import { useEffect, useState } from "react";
import { RestBanner } from "../../components/RestBanner";
import { Sheet } from "../../components/Sheet";
import { feedbackStore } from "../../feedback/store";
import { useGame, useGameStore } from "../../game/useGame";
import { strings } from "../../i18n";
import { HUMAN, isModuleId, moduleOf, type LocalTable } from "../../tables/store";
import { characterName } from "../../bots/characterNames";
import { useTables, useTablesStore } from "../../tables/useTables";
import ts from "../table/Table.module.css";
import { ModuleTable } from "./ModuleTable";

const t = strings.tables;
const m = strings.tableMenu;

/** Bilgisayara karşı adlar: oyuncu 0. koltukta, sonraki koltuklar rakipler (karakter adları; eski kayıtta eski adlar). */
export function localNames(players: number, cast?: LocalTable["cast"]): string[] {
  if (cast && cast.length === players - 1) return [strings.table.you, ...cast.map(characterName)];
  const [right, top, left] = strings.players.opponents;
  const bots = players === 2 ? [top] : players === 3 ? [right, left] : [right, top, left];
  return [strings.table.you, ...bots];
}

/**
 * Yeni oyunların bilgisayara karşı masası. Ekran açılınca kayıtlı oyun sürer, kapanınca (geri,
 * Ayarlar, davet kabulü) botlar durur; oyun kayıtlı kalır.
 */
export function PlayScreen() {
  const store = useGameStore();
  const tables = useTablesStore();
  const game = useGame((st) => st.gameId);
  const settings = useGame((st) => st.settings);
  const view = useTables((st) => st.view);
  const table = useTables((st) => st.table);
  const pausedAt = useTables((st) => st.pausedAt);
  const autoplay = useTables((st) => st.autoplay);

  useEffect(() => {
    if (isModuleId(game) && tables.getState().table?.game !== game) tables.getState().resume(game);
    if (tables.getState().table === null) store.getState().closeScreen();
    return () => tables.getState().leave();
  }, [game, store, tables]);

  if (view === null || table === null || table.game !== game) return null;
  const { act, nextRound, start, abandon, pauseGame, unpause, takeOver } = tables.getState();
  const names = localNames(table.players, table.cast);
  const cast = table.cast;
  const exit = () => store.getState().closeScreen();
  return (
    <ModuleTable
      game={table.game}
      view={view}
      seats={{ names, note: () => null, timer: null, character: (seat) => cast?.[seat - 1] ?? null }}
      // Karar bekleyenler `acting`ten: sıra rakipteyken de karar bizden beklenebilir (tavlada katlamaya cevap).
      canAct={pausedAt === null && view.phase === "play" && moduleOf(table.game).acting(table.state).includes(HUMAN)}
      settings={settings}
      act={act}
      onNext={nextRound}
      onNewGame={() => start(table.game)}
      onExit={exit}
      exitLabel={t.toGamePage}
      banner={autoplay && <RestBanner text={strings.pause.resting} onBack={takeOver} />}
      pause={
        view.phase === "over"
          ? undefined
          : { stopped: pausedAt === null ? null : { by: null, since: pausedAt, skipAt: Infinity }, canStop: true, pause: pauseGame, resume: unpause }
      }
      renderMenu={(close) => (
        <PlayMenu
          onClose={close}
          onRules={() => {
            close();
            store.getState().openRules(table.game);
          }}
          onSettings={() => {
            close();
            store.getState().openSettings(table.game);
          }}
          onFeedback={() => {
            close();
            feedbackStore.getState().show({ page: "write", kind: "bug", where: table.game, atTable: true });
          }}
          onLeave={() => {
            close();
            exit();
          }}
          onHome={() => {
            close();
            store.getState().goTo("menu");
          }}
          onAbandon={() => {
            close();
            abandon();
            exit();
          }}
        />
      )}
    />
  );
}

function PlayMenu({ onClose, onRules, onSettings, onFeedback, onLeave, onHome, onAbandon }: { onClose(): void; onRules(): void; onSettings(): void; onFeedback(): void; onLeave(): void; onHome(): void; onAbandon(): void }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <Sheet title={confirm ? m.abandonConfirm : m.title} onClose={onClose}>
      {confirm ? (
        <div className={ts.buttonRow}>
          <button type="button" className={ts.secondary} onClick={() => setConfirm(false)}>
            {m.cancel}
          </button>
          <button type="button" className={ts.danger} onClick={onAbandon}>
            {m.abandonYes}
          </button>
        </div>
      ) : (
        <div className={ts.menuList}>
          <button type="button" className={ts.menuItem} onClick={onRules}>
            <span className={ts.optionName}>{strings.gameMenu.rules}</span>
          </button>
          <button type="button" className={ts.menuItem} onClick={onSettings}>
            <span className={ts.optionName}>{m.settings}</span>
            <span className={ts.optionHint}>{t.settingsMenuHint}</span>
          </button>
          <button type="button" className={ts.menuItem} onClick={onFeedback}>
            <span className={ts.optionName}>{strings.feedback.title}</span>
            <span className={ts.optionHint}>{strings.feedback.hint}</span>
          </button>
          <button type="button" className={ts.menuItem} onClick={onLeave}>
            <span className={ts.optionName}>{t.leaveTable}</span>
            <span className={ts.optionHint}>{t.leaveTableHint}</span>
          </button>
          <button type="button" className={ts.menuItem} onClick={onHome}>
            <span className={ts.optionName}>{m.toMenu}</span>
            <span className={ts.optionHint}>{m.toMenuHint}</span>
          </button>
          <button type="button" className={ts.menuItem} onClick={() => setConfirm(true)}>
            <span className={ts.optionName}>{m.abandon}</span>
          </button>
        </div>
      )}
    </Sheet>
  );
}
