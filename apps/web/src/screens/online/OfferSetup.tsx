import { BOT_LEVELS, TURN_SECONDS, type BotLevel, type GameKind, type TurnSeconds } from "@king/protocol";
import { LEVELS } from "@king/games";
import type { SelectionMode } from "@king/engine";
import { useState } from "react";
import { Segmented, ValueRow, formStyles as f } from "../../components/Form";
import { FriendsIcon } from "../../components/icons";
import { Sheet } from "../../components/Sheet";
import { CLASSIC_PROFILE_ID, selectedProfile } from "../../game/ruleProfiles";
import { useGame, useGameStore } from "../../game/useGame";
import { gameInfo } from "../../games/catalog";
import { format, strings } from "../../i18n";
import { DEFAULT_EXTRAS, gameChoice, openMax, type RoomExtras } from "../../online/lobbyLink";
import type { GameChoice } from "../../online/store";
import { isModuleId, moduleOf } from "../../tables/store";
import { useTablesStore } from "../../tables/useTables";
import { PlayersField, QuickFields, RuleFields } from "../tables/GameSettings";
import s from "./Players.module.css";

const t = strings.online;

/** Davetten önce seçilen oyunun ayarları: kurallar (oyuna göre), kişi sayısı, yapay zekâ ve sıra süresi. */
export function OfferSetup({ kind, name, onClose, onSend }: { kind: GameKind; name: string; onClose(): void; onSend(choice: GameChoice, extras: RoomExtras): void }) {
  const game = useGameStore();
  const tables = useTablesStore();
  const profiles = useGame((st) => st.ruleProfiles);
  const profile = selectedProfile(profiles, strings.rules.classicName);
  const [mode, setMode] = useState<SelectionMode | null>(null);
  const [botLevel, setBotLevel] = useState<BotLevel>(DEFAULT_EXTRAS.botLevel);
  const [turnSeconds, setTurnSeconds] = useState<TurnSeconds>(DEFAULT_EXTRAS.turnSeconds);
  const seats = isModuleId(kind) ? moduleOf(kind).seats : [4];
  const open = openMax(kind) !== null;
  const live = isModuleId(kind) && moduleOf(kind).live !== undefined;
  const bots = !open && Math.max(...seats) > 2 && !(kind !== "king" && gameInfo(kind).chance);

  const send = () => {
    const choice = gameChoice(kind, game, tables);
    onSend(choice.game === "king" && mode !== null ? { ...choice, rules: { ...choice.rules, selectionMode: mode } } : choice, { botLevel, turnSeconds });
  };

  return (
    <Sheet title={strings.games[kind].name} subtitle={format(strings.lobby.setupHint, { name })} onClose={onClose} fixed>
      <ul className={f.list}>
        {isModuleId(kind) ? (
          <>
            {!open && seats.length > 1 && <PlayersField game={kind} />}
            <QuickFields game={kind} />
            <RuleFields game={kind} withoutQuick />
          </>
        ) : (
          <>
            <Segmented<SelectionMode>
              id="offer-mode"
              label={t.selectionMode}
              options={["secmeli", "naturel"]}
              value={mode ?? profile.rules.selectionMode}
              labelOf={(m) => strings.newGame[m]}
              onChange={setMode}
            />
            {profiles.custom.length > 0 && (
              <ValueRow
                name={strings.newGame.tableRules}
                options={[CLASSIC_PROFILE_ID, ...profiles.custom.map((p) => p.id)]}
                value={profile.id}
                labelOf={(id) => profiles.custom.find((p) => p.id === id)?.name ?? strings.rules.classicName}
                onChange={(id) => {
                  setMode(null);
                  game.getState().selectRuleProfile(id);
                }}
              />
            )}
          </>
        )}
        {bots && (
          <Segmented
            id="offer-bots"
            label={t.botLevel}
            options={kind === "king" ? BOT_LEVELS : LEVELS}
            value={botLevel}
            labelOf={(d: BotLevel) => strings.difficulty[`${d}Short`]}
            ariaLabelOf={(d: BotLevel) => strings.difficulty[d]}
            onChange={setBotLevel}
          />
        )}
        {!live && (
          <Segmented
            id="offer-timer"
            label={t.turnTime}
            options={TURN_SECONDS.map(String) as readonly string[]}
            value={String(turnSeconds)}
            labelOf={(o) => (o === "0" ? t.noTimer : format(t.seconds, { n: o }))}
            onChange={(o) => setTurnSeconds(Number(o) as TurnSeconds)}
          />
        )}
      </ul>
      <div className={f.checksFoot}>
        <button type="button" className={[f.primary, s.send].join(" ")} onClick={send}>
          <FriendsIcon size={22} /> {strings.lobby.sendInvite}
        </button>
      </div>
    </Sheet>
  );
}
