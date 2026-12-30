import { GAME_KINDS, NAME_MAX_LENGTH, cleanName, outgoingInvitesFor, type GameKind, type LobbyPlayer } from "@king/protocol";
import { useEffect, useState } from "react";
import { formStyles as f } from "../../components/Form";
import { Sheet } from "../../components/Sheet";
import { useGameStore } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { displayName, type OutgoingInvite } from "../../online/lobby";
import { gameChoice, hasRoomLeft, inviteToTable } from "../../online/lobbyLink";
import { OfferSetup } from "./OfferSetup";
import { useLobby, useLobbyStore } from "../../online/useLobby";
import { useOnline, useOnlineStore } from "../../online/useOnline";
import { GameEmblem } from "../../components/GameEmblem";
import { gameInfo } from "../../games/catalog";
import { InlineBadge, RatingLink, RatingsSheet } from "../rating/Rating";
import { useTablesStore } from "../../tables/useTables";
import o from "./Online.module.css";
import s from "./Players.module.css";

const t = strings.lobby;

function outgoingText(invite: OutgoingInvite): string {
  const map = t.outgoing as Record<string, string>;
  return map[invite.state] ?? t.outgoing.error;
}

/** Çevrimiçi oyuncular: kendi adın, liste, "Davet et" (ana menüdeki sayıdan ve lobiden açılır). */
export function PlayersSheet({ onClose }: { onClose(): void }) {
  const game = useGameStore();
  const online = useOnlineStore();
  const lobby = useLobbyStore();
  const tables = useTablesStore();
  /** Masan yoksa davetten önce oyun seçilir. */
  const [picking, setPicking] = useState<LobbyPlayer | null>(null);
  /** Seçilen oyun: davetten önce ayarları gösterilir. */
  const [setup, setSetup] = useState<GameKind | null>(null);
  const [ratings, setRatings] = useState(false);
  const status = useLobby((st) => st.status);
  const me = useLobby((st) => st.me);
  const count = useLobby((st) => st.count);
  const players = useLobby((st) => st.players);
  const outgoing = useLobby((st) => st.outgoing);
  const savedName = useOnline((st) => st.name);
  const room = useOnline((st) => st.room);
  const session = useOnline((st) => st.session);
  const [name, setName] = useState(savedName);

  useEffect(() => {
    lobby.getState().watch(true);
    return () => lobby.getState().watch(false);
  }, [lobby]);

  // Oyun sürerken teklif gönderilemez; lobide boş koltuk yoksa da.
  const inGame = session !== null && room !== null && room.phase !== "lobby";
  const full = room?.phase === "lobby" && !hasRoomLeft(room);
  const pendingCount = outgoing.filter((x) => x.state === "sending" || x.state === "pending").length;
  const maxInvites = outgoingInvitesFor(room?.game ?? "king");
  const tooMany = pendingCount >= maxInvites;
  const nameChanged = (cleanName(name) ?? "") !== (cleanName(savedName) ?? "");

  const offer = (player: LobbyPlayer, kind: GameKind) => inviteToTable(player, gameChoice(kind, game, tables), game, online, lobby);

  if (picking !== null && setup !== null) {
    return (
      <OfferSetup
        key={setup}
        kind={setup}
        name={displayName(picking, t.anonymous)}
        onClose={() => setSetup(null)}
        onSend={(choice, extras) => inviteToTable(picking, choice, game, online, lobby, extras)}
      />
    );
  }

  if (picking !== null) {
    return (
      <Sheet key="pick" title={t.pickGame} subtitle={format(t.pickGameHint, { name: displayName(picking, t.anonymous) })} onClose={() => setPicking(null)} fixed>
        <div className={s.games}>
          {GAME_KINDS.filter((kind) => gameInfo(kind).ready).map((kind) => (
            <button key={kind} type="button" className={s.gamePick} onClick={() => setSetup(kind)}>
              <GameEmblem game={kind} />
              {strings.games[kind].name}
            </button>
          ))}
        </div>
      </Sheet>
    );
  }

  if (ratings) return <RatingsSheet key="ratings" onClose={() => setRatings(false)} />;

  return (
    <Sheet title={t.title} subtitle={count === null ? t.connecting : format(t.subtitle, { n: count })} onClose={onClose} fixed>
      <form
        className={s.me}
        onSubmit={(e) => {
          e.preventDefault();
          online.getState().setName(cleanName(name) ?? "");
        }}
      >
        <label className={o.field}>
          <span className={o.label}>
            {t.nameLabel}
            {me && <span className={s.code}> · {format(t.code, { code: me.code })}</span>}
          </span>
          <span className={s.nameRow}>
            <input
              className={o.input}
              value={name}
              maxLength={NAME_MAX_LENGTH}
              placeholder={t.namePlaceholder}
              autoComplete="nickname"
              onChange={(e) => setName(e.target.value)}
            />
            <button type="submit" className={f.secondary} disabled={!nameChanged}>
              {t.saveName}
            </button>
          </span>
        </label>
      </form>

      <RatingLink onOpen={() => setRatings(true)} />

      {inGame && <p className={s.note}>{t.inGame}</p>}
      {!inGame && full && <p className={s.note}>{t.roomFull}</p>}
      {!inGame && !full && tooMany && <p className={s.note}>{format(t.tooMany, { n: maxInvites })}</p>}
      {players?.some((p) => p.status === "playing") && !inGame && <p className={s.note}>{t.busyHint}</p>}

      {status !== "on" || players === null ? (
        <p className={s.note} role="status">
          {t.connecting}
        </p>
      ) : players.length === 0 ? (
        <p className={s.note}>{t.empty}</p>
      ) : (
        <ul className={[f.list, s.list].join(" ")} aria-label={t.title}>
          {players.map((p) => (
            <PlayerRow
              key={p.id}
              player={p}
              outgoing={outgoing.find((x) => x.to.id === p.id) ?? null}
              disabled={inGame || full || tooMany}
              onOffer={() => (session === null ? setPicking(p) : offer(p, room?.game ?? "king"))}
              onCancel={(id) => lobby.getState().cancel(id)}
            />
          ))}
        </ul>
      )}
    </Sheet>
  );
}

function PlayerRow({
  player,
  outgoing,
  disabled,
  onOffer,
  onCancel,
}: {
  player: LobbyPlayer;
  outgoing: OutgoingInvite | null;
  disabled: boolean;
  onOffer(): void;
  onCancel(id: string): void;
}) {
  const name = displayName(player, t.anonymous);
  const waiting = outgoing !== null && (outgoing.state === "sending" || outgoing.state === "pending");
  return (
    <li className={f.row}>
      <span className={o.avatar} aria-hidden="true">
        {name.charAt(0)}
      </span>
      <span className={f.rowText}>
        <span className={f.rowName}>
          <InlineBadge title={player.title} />
          {name}
          {player.name !== null && <span className={s.code}> {format(t.code, { code: player.code })}</span>}
        </span>
        <span className={f.rowHint}>
          <span className={[s.dot, s[player.status]].join(" ")} aria-hidden="true" />
          {t.status[player.status]}
          {player.total !== undefined && ` · ${format(strings.rating.totalPoints, { n: player.total })}`}
          {outgoing && <span className={s.result}> · {outgoingText(outgoing)}</span>}
        </span>
      </span>
      {waiting && outgoing.id !== null ? (
        <button type="button" className={f.secondary} onClick={() => onCancel(outgoing.id!)}>
          {t.cancel}
        </button>
      ) : (
        <button
          type="button"
          className={s.offer}
          disabled={disabled || waiting}
          aria-label={format(t.offerLabel, { name })}
          onClick={onOffer}
        >
          {t.offer}
        </button>
      )}
    </li>
  );
}
