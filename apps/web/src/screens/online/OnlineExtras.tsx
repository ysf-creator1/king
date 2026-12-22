/** Çevrimiçi masaların ortak ekleri: "Masaya dön" şeridi, rövanş isteği ve bu masadaki seri skoru. */
import type { RoomInfo } from "@king/protocol";
import { useEffect, useRef, useState } from "react";
import { format, strings } from "../../i18n";
import { useOnline, useOnlineStore } from "../../online/useOnline";
import s from "./Online.module.css";

const t = strings.online;

/** Süre aşımı yüzünden yerine yapay zekâ oynuyorsa üstte şerit ve "Masaya dön". */
export function IdleBanner({ room, mySeat }: { room: RoomInfo; mySeat: number }) {
  const online = useOnlineStore();
  const slot = room.seats[mySeat];
  if (slot?.kind !== "human" || !slot.away || !slot.connected || room.phase !== "playing") return null;
  return (
    <div className={s.idleBanner} role="status" data-testid="idle-banner">
      <span>{t.idleAway}</span>
      <button type="button" onClick={() => online.getState().back()}>
        {t.backToTable}
      </button>
    </div>
  );
}

/** Hamle reddedilince masada kısa not (bir kez). */
export function useRejectNotice(): { id: number; text: string } | null {
  const rejected = useOnline((st) => st.moveRejected);
  return rejected > 0 ? { id: rejected, text: t.moveRejected } : null;
}

/** Oyun sonu penceresinde: seri skoru, misafire "Rövanş iste", kurucuya kimin istediği. */
export function RematchExtra({ room, mySeat, names }: { room: RoomInfo; mySeat: number; names: readonly string[] }) {
  const online = useOnlineStore();
  const [asked, setAsked] = useState(false);
  const phase = useRef(room.phase);
  useEffect(() => {
    if (phase.current !== room.phase && room.phase !== "over") setAsked(false);
    phase.current = room.phase;
  }, [room.phase]);
  const series = room.series ?? [];
  const played = series.reduce((a, b) => a + b, 0);
  const score = series.map((n, seat) => `${seat === mySeat ? strings.online.you : names[seat]} ${n}`).join(" – ");
  const asks = (room.rematchAsks ?? []).filter((seat) => seat !== mySeat);
  const isHost = room.host === mySeat;
  return (
    <div className={s.rematch}>
      {played > 1 && <p className={s.series}>{format(t.series, { score })}</p>}
      {isHost && asks.length > 0 && <p className={s.rematchNote}>{format(t.rematchWanted, { names: asks.map((seat) => names[seat]).join(", ") })}</p>}
      {!isHost &&
        (asked || (room.rematchAsks ?? []).includes(mySeat) ? (
          <p className={s.rematchNote} role="status">
            {t.rematchAsked} {t.rematchHostHint}
          </p>
        ) : (
          <button
            type="button"
            className={s.rematchButton}
            onClick={() => {
              setAsked(true);
              online.getState().rematch();
            }}
          >
            {t.rematchAsk}
          </button>
        ))}
    </div>
  );
}
