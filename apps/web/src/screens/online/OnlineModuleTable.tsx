import type { ModuleRoomInfo } from "@king/protocol";
import { useGame, useGameStore } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { openMax } from "../../online/lobbyLink";
import type { OnlineModuleTable as TableState } from "../../online/store";
import { useOnline, useOnlineStore } from "../../online/useOnline";
import { ModuleTable } from "../tables/ModuleTable";
import { IdleBanner, usePause, useRejectNotice } from "./OnlineExtras";
import { botSeats, OnlineMenu, seatCharacters, seatNames, seatRating } from "./OnlineTable";
import { RematchPanel } from "./Rematch";

const t = strings.online;

/** King dışındaki oyunların çevrimiçi masası: ortak masa çerçevesi, sunucudan gelen görüşle. */
export function OnlineModuleTable({ room, table, mySeat }: { room: ModuleRoomInfo; table: TableState; mySeat: number }) {
  const gameStore = useGameStore();
  const online = useOnlineStore();
  const settings = useGame((st) => st.settings);
  const { view, pending, wait, deadline } = table;
  const { move, ready } = online.getState();
  const notice = useRejectNotice();
  const reactIn = useOnline((st) => st.reactIn);
  const names = seatNames(room.seats);
  const bots = botSeats(room.seats);
  const characters = seatCharacters(room.seats);
  const pause = usePause(room, mySeat, names);
  const race = openMax(room.game) !== null;
  const leave = () => {
    online.getState().leave();
    gameStore.getState().goTo("menu");
  };
  return (
    <ModuleTable
      game={room.game}
      view={view}
      seats={{
        names,
        note: (seat) => {
          const slot = room.seats[seat];
          if (slot?.kind !== "human") return null;
          return slot.away ? (race ? t.awayRace : t.away) : slot.connected ? null : t.disconnected;
        },
        timer: deadline !== null && wait === "turn" ? { seats: pending, deadline } : null,
        character: (seat) => characters[seat] ?? null,
        rated: { game: room.game, of: (seat) => seatRating(room.seats[seat]) },
      }}
      canAct={wait === "turn" && pending.includes(mySeat)}
      settings={settings}
      act={move}
      onNext={ready}
      onExit={leave}
      online
      banner={<IdleBanner room={room} mySeat={mySeat} />}
      notice={notice}
      pause={pause}
      reactions={{ bots: race ? bots.filter((seat) => room.seats[seat]?.kind === "bot") : bots, incoming: reactIn, send: online.getState().sendReact }}
      rematch={<RematchPanel room={room} mySeat={mySeat} names={names} winners={view.winners ?? []} onLeave={leave} />}
      exitLabel={strings.gameOver.mainMenu}
      waiting={view.phase === "roundOver" && wait === "ready" && !pending.includes(mySeat) ? format(t.waitingPlayers, { n: pending.length }) : null}
      renderMenu={(close) => (
        <OnlineMenu
          race={race}
          onClose={close}
          onRules={() => {
            close();
            gameStore.getState().openRules(room.game);
          }}
          onSettings={() => {
            close();
            gameStore.getState().openSettings(room.game);
          }}
          onToMenu={() => {
            online.getState().suspend();
            gameStore.getState().goTo("menu");
          }}
          onLeave={leave}
        />
      )}
    />
  );
}
