/** Çevrimiçi masaların ortak ekleri: "Masaya dön" şeridi ve reddedilen hamle notu. */
import type { RoomInfo } from "@king/protocol";
import { strings } from "../../i18n";
import { openMax } from "../../online/lobbyLink";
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
      <span>{openMax(room.game) === null ? t.idleAway : t.idleRace}</span>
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
