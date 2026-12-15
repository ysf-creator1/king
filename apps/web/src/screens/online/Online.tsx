import { strings } from "../../i18n";
import { useOnline } from "../../online/useOnline";
import { Lobby } from "./Lobby";
import { OnlineHome } from "./OnlineHome";
import { OnlineTable } from "./OnlineTable";
import s from "./Online.module.css";

/** Çevrimiçi bölüm: odada değilse giriş, lobide lobi, oyunda masa. */
export function Online() {
  const session = useOnline((st) => st.session);
  const room = useOnline((st) => st.room);
  const game = useOnline((st) => st.game);
  const status = useOnline((st) => st.status);

  let screen;
  if (session === null || room === null) screen = <OnlineHome />;
  else if (room.phase === "lobby" || game === null) screen = <Lobby room={room} mySeat={session.seat} />;
  else screen = <OnlineTable room={room} game={game} mySeat={session.seat} />;

  return (
    <>
      {status === "reconnecting" && (
        <p className={s.banner} role="status">
          {strings.online.reconnecting}
        </p>
      )}
      {screen}
    </>
  );
}
