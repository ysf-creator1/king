import type { Seat } from "@king/engine";
import { unrotateSeat, type RoomInfo, type SeatStatus } from "@king/protocol";
import { useState } from "react";
import { Sheet } from "../../components/Sheet";
import { useGame, useGameStore } from "../../game/useGame";
import { format, strings } from "../../i18n";
import type { OnlineGame } from "../../online/store";
import { useOnline, useOnlineStore } from "../../online/useOnline";
import { TableView } from "../table/Table";
import ts from "../table/Table.module.css";
import { LeaveSheet } from "./LeaveSheet";

const t = strings.online;

/** Plakadaki ad: insanın takma adı ya da koltuğa göre yapay zekâ adı ("Can · YZ"). */
export function seatName(slot: SeatStatus, absoluteSeat: Seat): string {
  if (slot.kind === "human") return slot.name;
  if (slot.kind === "bot") return format(t.botName, { name: t.botNames[absoluteSeat] });
  return "—";
}

/** Çevrimiçi masa menüsü: ayarlar, ana menüye dön (oda açık kalır), odadan çık. */
function OnlineMenu({ onClose, onSettings, onToMenu, onLeave }: { onClose(): void; onSettings(): void; onToMenu(): void; onLeave(): void }) {
  const [confirm, setConfirm] = useState(false);
  if (confirm) return <LeaveSheet onCancel={() => setConfirm(false)} onLeave={onLeave} />;
  return (
    <Sheet title={strings.tableMenu.title} onClose={onClose}>
      <div className={ts.menuList}>
        <button type="button" className={ts.menuItem} onClick={onSettings}>
          <span className={ts.optionName}>{strings.tableMenu.settings}</span>
          <span className={ts.optionHint}>{strings.tableMenu.settingsHint}</span>
        </button>
        <button type="button" className={ts.menuItem} onClick={onToMenu}>
          <span className={ts.optionName}>{t.menuToMenu}</span>
          <span className={ts.optionHint}>{t.menuToMenuHint}</span>
        </button>
        <button type="button" className={ts.menuItem} onClick={() => setConfirm(true)}>
          <span className={ts.optionName}>{t.leave}</span>
        </button>
      </div>
    </Sheet>
  );
}

/** Çevrimiçi oyunun masası: masa ekranı, sunucudan gelen görüşle. */
export function OnlineTable({ room, game, mySeat }: { room: RoomInfo; game: OnlineGame; mySeat: Seat }) {
  const gameStore = useGameStore();
  const online = useOnlineStore();
  const settings = useGame((st) => st.settings);
  const heldTrick = useOnline((st) => st.heldTrick);
  const flash = useOnline((st) => st.flash);
  const startedAt = useOnline((st) => st.startedAt);
  const { view, pending, wait, deadline } = game;

  /** Göreli koltuğun odadaki durumu. */
  const slotOf = (seat: Seat) => room.seats[unrotateSeat(seat, mySeat)];
  const names = ([0, 1, 2, 3] as const).map((seat) => seatName(slotOf(seat), unrotateSeat(seat, mySeat)));
  const mine = pending.includes(0) && !heldTrick;
  const toMenu = () => {
    online.getState().suspend();
    gameStore.getState().goTo("menu");
  };
  const leave = () => {
    online.getState().leave();
    gameStore.getState().goTo("menu");
  };
  const actions = online.getState();

  let waitNote: string | null = null;
  if (wait === "redeal" && !pending.includes(0)) waitNote = t.waitingRedeal;
  const summaryWaiting = wait === "ready" && view.phase === "handComplete" && !pending.includes(0) ? format(t.waitingPlayers, { n: pending.length }) : null;
  const timerSeats = wait === "ready" ? [] : pending;

  return (
    <TableView
      view={view}
      names={names}
      heldTrick={heldTrick}
      flash={flash}
      settings={settings}
      myTurn={mine && wait === "turn" && view.phase === "play"}
      selecting={mine && wait === "turn" && view.phase === "select"}
      offerRedeal={mine && wait === "redeal"}
      createdAt={startedAt}
      actions={{
        playCard: actions.playCard,
        selectContract: actions.selectContract,
        requestRedeal: actions.requestRedeal,
        declineRedeal: actions.keepHand,
        nextHand: actions.ready,
        ...(room.host === mySeat ? { newGame: actions.rematch } : {}),
        toMenu: leave,
      }}
      coach={null}
      online={{
        seatNote: (seat) => {
          const slot = slotOf(seat);
          if (slot.kind !== "human") return null;
          return slot.away ? t.away : slot.connected ? null : t.disconnected;
        },
        timer: deadline !== null && timerSeats.length > 0 ? { seats: timerSeats, deadline } : null,
        waitNote,
        summaryWaiting,
      }}
      renderMenu={(close) => (
        <OnlineMenu
          onClose={close}
          onSettings={() => {
            close();
            gameStore.getState().openScreen("settings");
          }}
          onToMenu={toMenu}
          onLeave={leave}
        />
      )}
    />
  );
}
