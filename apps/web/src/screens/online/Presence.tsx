import { useEffect, useState } from "react";
import { OfflineIcon } from "../../components/icons";
import { playSound, vibrate } from "../../game/feedback";
import { useGame, useGameStore } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { displayName } from "../../online/lobby";
import { acceptInvite } from "../../online/lobbyLink";
import { useLobby, useLobbyStore } from "../../online/useLobby";
import { useOnlineStore } from "../../online/useOnline";
import { formatCode } from "./OnlineHome";
import { PlayersSheet } from "./PlayersSheet";
import s from "./Players.module.css";

const t = strings.lobby;

/**
 * Ana menünün sol üstü: lobiye bağlıyken "● 12 çevrimiçi" (dokununca liste), değilken
 * "İnternetsiz oynanır" rozeti.
 */
export function PresenceChip({ offlineClassName }: { offlineClassName: string | undefined }) {
  const status = useLobby((st) => st.status);
  const count = useLobby((st) => st.count);
  const [open, setOpen] = useState(false);
  if (status !== "on" || count === null) {
    return (
      <span className={offlineClassName}>
        <OfflineIcon size={14} />
        {strings.app.offlineBadge}
      </span>
    );
  }
  return (
    <>
      <button type="button" className={s.chip} aria-label={format(t.countLabel, { n: count })} onClick={() => setOpen(true)}>
        <span className={s.dot} aria-hidden="true" />
        {format(t.count, { n: count })}
      </button>
      {open && <PlayersSheet onClose={() => setOpen(false)} />}
    </>
  );
}

/** Gelen oyun teklifi: hangi ekranda olunursa olunsun üstte görünür (bir seferde biri). */
export function InviteBanner() {
  const game = useGameStore();
  const online = useOnlineStore();
  const lobby = useLobbyStore();
  const first = useLobby((st) => st.incoming[0] ?? null);
  const sound = useGame((st) => st.settings.sound);
  const vibration = useGame((st) => st.settings.vibration);
  const id = first?.invite.id;

  useEffect(() => {
    if (id === undefined) return;
    if (sound) playSound("turn");
    if (vibration) vibrate([60, 80, 60]);
    // Yalnız yeni teklif geldiğinde.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (first === null) return null;
  const { invite } = first;
  const from = displayName(invite.from, t.anonymous);
  return (
    <section className={s.banner} role="alertdialog" aria-labelledby="invite-title" aria-describedby="invite-hint">
      <p id="invite-title" className={s.bannerTitle}>
        {format(t.invitedTitle, { name: from })}
      </p>
      <p id="invite-hint" className={s.bannerHint}>
        {format(t.invitedHint, { code: formatCode(invite.room) })}
      </p>
      <div className={s.bannerButtons}>
        <button type="button" className={s.decline} onClick={() => lobby.getState().reply(invite.id, false)}>
          {t.decline}
        </button>
        <button type="button" className={s.accept} onClick={() => acceptInvite(invite, game, online, lobby)}>
          {t.accept}
        </button>
      </div>
    </section>
  );
}
