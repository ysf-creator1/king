/** Çevrimiçi masaların ortak ekleri: "Masaya dön" şeridi ve reddedilen hamle notu. */
import { PAUSE_MAX_SEATS, type RoomInfo } from "@king/protocol";
import { strings } from "../../i18n";
import { openMax } from "../../online/lobbyLink";
import { useOnline, useOnlineStore } from "../../online/useOnline";
import { RestBanner } from "../../components/RestBanner";
import type { PauseControl } from "../../components/Pause";

const t = strings.online;

/** Süre aşımı yüzünden yerine yapay zekâ oynuyorsa üstte şerit ve "Masaya dön". */
export function IdleBanner({ room, mySeat }: { room: RoomInfo; mySeat: number }) {
  const online = useOnlineStore();
  const slot = room.seats[mySeat];
  if (slot?.kind !== "human" || !slot.away || !slot.connected || room.phase !== "playing") return null;
  const race = openMax(room.game) !== null;
  const text = slot.resting ? (race ? strings.pause.restingRace : strings.pause.resting) : race ? t.idleRace : t.idleAway;
  return <RestBanner text={text} onBack={() => online.getState().back()} />;
}

/** Çevrimiçi masada ara verme: durum sunucudan gelir. Parti sürmüyorsa düğme yok. */
export function usePause(room: RoomInfo, mySeat: number, names: readonly string[]): PauseControl | undefined {
  const online = useOnlineStore();
  const pause = useOnline((st) => st.pause);
  if (room.phase !== "playing") return undefined;
  return {
    stopped: pause && { by: pause.seat === mySeat ? null : (names[pause.seat] ?? ""), since: pause.since, skipAt: pause.skipAt },
    canStop: openMax(room.game) === null || room.seats.length <= PAUSE_MAX_SEATS,
    pause: online.getState().pauseGame,
    resume: online.getState().unpause,
  };
}

/** Hamle reddedilince masada kısa not (bir kez). */
export function useRejectNotice(): { id: number; text: string } | null {
  const rejected = useOnline((st) => st.moveRejected);
  return rejected > 0 ? { id: rejected, text: t.moveRejected } : null;
}
