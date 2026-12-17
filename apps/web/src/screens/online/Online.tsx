import type { Seat } from "@king/engine";
import { strings } from "../../i18n";
import { useOnline } from "../../online/useOnline";
import { Lobby } from "./Lobby";
import { OnlineHome } from "./OnlineHome";
import { OnlineModuleTable } from "./OnlineModuleTable";
import { OnlineTable } from "./OnlineTable";
import s from "./Online.module.css";

/** Çevrimiçi bölüm: odada değilse giriş, lobide lobi, oyunda masa. */
export function Online() {
  const session = useOnline((st) => st.session);
  const room = useOnline((st) => st.room);
  const game = useOnline((st) => st.game);
  const table = useOnline((st) => st.table);
  const status = useOnline((st) => st.status);

  let screen;
  if (session === null || room === null) screen = <OnlineHome />;
  else if (room.phase !== "lobby" && room.game === "king" && game !== null) screen = <OnlineTable room={room} game={game} mySeat={session.seat as Seat} />;
  else if (room.phase !== "lobby" && room.game !== "king" && table !== null) screen = <OnlineModuleTable room={room} table={table} mySeat={session.seat} />;
  else screen = <Lobby room={room} mySeat={session.seat} />;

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
