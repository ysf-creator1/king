import { SEATS, type Seat } from "@king/engine";
import { unrotateSeat, type RoomInfo, type SeatRating, type SeatStatus } from "@king/protocol";
import { useState } from "react";
import { Sheet } from "../../components/Sheet";
import { useGame, useGameStore } from "../../game/useGame";
import { format, strings } from "../../i18n";
import type { OnlineGame } from "../../online/store";
import { useOnline, useOnlineStore } from "../../online/useOnline";
import { TableView } from "../table/Table";
import type { CharacterId } from "../../bots/characters";
import { characterByName } from "../../bots/characterNames";
import { feedbackStore } from "../../feedback/store";
import ts from "../table/Table.module.css";
import { LeaveSheet } from "./LeaveSheet";
import { IdleBanner, usePause } from "./OnlineExtras";
import { RematchPanel } from "./Rematch";

const t = strings.online;

/** Plakadaki adlar (mutlak koltuk sırasıyla): insanın takma adı ya da yapay zekâ adı ("Can · YZ"). */
export function seatNames(seats: readonly SeatStatus[]): string[] {
  const bots = botNamesFor(seats);
  return seats.map((slot, seat) => (slot.kind === "human" ? slot.name : slot.kind === "bot" ? format(t.botName, { name: bots[seat]! }) : "—"));
}

/** Koltuktaki insanın güç puanı; yapay zekâda ve eski sunucuda null. */
export const seatRating = (slot: SeatStatus | undefined): SeatRating | null => (slot?.kind === "human" ? (slot.rating ?? null) : null);

/** Tepki verebilecek bot koltukları (mutlak): yapay zekâ ve yerine yapay zekâ oynayan uzaktaki insan. */
export function botSeats(seats: readonly SeatStatus[]): number[] {
  return seats.flatMap((slot, seat) => (slot.kind === "bot" || (slot.kind === "human" && slot.away) ? [seat] : []));
}

/** Her koltuğun yapay zekâ adı: masadaki insanların adları kullanılmaz, yoksa iki "Deniz" olur. */
/** Koltukların bilgisayar karakteri (mutlak sıra): yalnız yapay zekâ koltuklarında. */
export function seatCharacters(seats: readonly SeatStatus[]): (CharacterId | null)[] {
  const bots = botNamesFor(seats);
  return seats.map((slot, seat) => (slot.kind === "bot" ? (characterByName(bots[seat]) ?? null)?.id ?? null : null));
}

export function botNamesFor(seats: readonly SeatStatus[]): string[] {
  const fold = (name: string) => name.toLocaleLowerCase("tr");
  const humans = new Set(seats.flatMap((x) => (x.kind === "human" ? [fold(x.name)] : [])));
  return t.botNames.filter((name) => !humans.has(fold(name)));
}

/** Çevrimiçi masa menüsü: ayarlar, ana menüye dön (oda açık kalır), odadan çık. */
export function OnlineMenu({ onClose, onRules, onSettings, onToMenu, onLeave, race = false }: { race?: boolean; onClose(): void; onRules?: () => void; onSettings(): void; onToMenu(): void; onLeave(): void }) {
  const [confirm, setConfirm] = useState(false);
  const online = useOnlineStore();
  if (confirm) return <LeaveSheet race={race} onCancel={() => setConfirm(false)} onLeave={onLeave} />;
  return (
    <Sheet title={strings.tableMenu.title} onClose={onClose}>
      <div className={ts.menuList}>
        {onRules && (
          <button type="button" className={ts.menuItem} onClick={onRules}>
            <span className={ts.optionName}>{strings.gameMenu.rules}</span>
          </button>
        )}
        <button type="button" className={ts.menuItem} onClick={onSettings}>
          <span className={ts.optionName}>{strings.tableMenu.settings}</span>
          <span className={ts.optionHint}>{strings.tableMenu.settingsHint}</span>
        </button>
        <button
          type="button"
          className={ts.menuItem}
          onClick={() => {
            onClose();
            feedbackStore.getState().show({ page: "write", kind: "bug", where: online.getState().room?.game ?? null, atTable: true });
          }}
        >
          <span className={ts.optionName}>{strings.feedback.title}</span>
          <span className={ts.optionHint}>{strings.feedback.hint}</span>
        </button>
        <button type="button" className={ts.menuItem} onClick={onToMenu}>
          <span className={ts.optionName}>{t.menuToMenu}</span>
          <span className={ts.optionHint}>{race ? t.menuToMenuHintRace : t.menuToMenuHint}</span>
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
  const reactIn = useOnline((st) => st.reactIn);
  const { view, pending, wait, deadline } = game;

  /** Göreli koltuğun odadaki durumu. */
  const slotOf = (seat: Seat) => room.seats[unrotateSeat(seat, mySeat)];
  const allNames = seatNames(room.seats);
  const names = ([0, 1, 2, 3] as const).map((seat) => allNames[unrotateSeat(seat, mySeat)]!);
  const allCharacters = seatCharacters(room.seats);
  const characters = ([0, 1, 2, 3] as const).map((seat) => allCharacters[unrotateSeat(seat, mySeat)] ?? null);
  const pause = usePause(room, mySeat, allNames);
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
  const best = Math.max(...view.totals);
  const winners = SEATS.filter((seat) => (view.kingBy !== null ? view.kingBy === seat : view.totals[seat] === best)).map((seat) => unrotateSeat(seat, mySeat));
  const timerSeats = wait === "ready" ? [] : pending;

  return (
    <TableView
      view={view}
      names={names}
      characters={characters}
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
        toMenu: leave,
      }}
      coach={null}
      banner={<IdleBanner room={room} mySeat={mySeat} />}
      pause={pause}
      reactions={{ mySeat, names: allNames, bots: botSeats(room.seats), incoming: reactIn, send: actions.sendReact }}
      online={{
        seatNote: (seat) => {
          const slot = slotOf(seat);
          if (slot.kind !== "human") return null;
          return slot.away ? t.away : slot.connected ? null : t.disconnected;
        },
        rating: (seat) => seatRating(slotOf(seat)),
        timer: deadline !== null && timerSeats.length > 0 ? { seats: timerSeats, deadline } : null,
        waitNote,
        summaryWaiting,
        rematch: <RematchPanel room={room} mySeat={mySeat} names={allNames} winners={winners} onLeave={leave} />,
      }}
      renderMenu={(close) => (
        <OnlineMenu
          onClose={close}
          onSettings={() => {
            close();
            gameStore.getState().openSettings("king");
          }}
          onToMenu={toMenu}
          onLeave={leave}
        />
      )}
    />
  );
}
