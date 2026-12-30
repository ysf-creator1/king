import type { RoomInfo, SeatStatus } from "@king/protocol";
import { useEffect, useState } from "react";
import { ScreenHeader, formStyles as f } from "../../components/Form";
import { ShareIcon } from "../../components/icons";
import { differingKeys } from "../../game/ruleProfiles";
import { useGameStore } from "../../game/useGame";
import { gameInfo } from "../../games/catalog";
import { format, strings } from "../../i18n";
import { leaveOnlineScreen } from "../../nav/appNav";
import { inviteLink } from "../../online/config";
import { hasRoomLeft, openMax } from "../../online/lobbyLink";
import { useOnlineStore } from "../../online/useOnline";
import { formatCode } from "./OnlineHome";
import { InlineBadge } from "../rating/Rating";
import { botNamesFor, seatRating } from "./OnlineTable";
import { LeaveSheet } from "./LeaveSheet";
import { PlayersSheet } from "./PlayersSheet";
import { useLobby } from "../../online/useLobby";
import { FriendsIcon } from "../../components/icons";
import { changedRules, quickRules } from "../tables/fieldText";
import { moduleOf } from "../../tables/store";
import s from "./Online.module.css";

const t = strings.online;

function seatLine(seat: SeatStatus, index: number, room: RoomInfo): { name: string; note: string | null } {
  switch (seat.kind) {
    case "human":
      return {
        name: seat.name,
        note: seat.away ? t.away : seat.connected ? null : t.disconnected,
      };
    case "bot":
      return room.game !== "king" && gameInfo(room.game).chance
        ? { name: botNamesFor(room.seats)[index]!, note: null }
        : {
            name: format(t.botLevelName, {
              name: botNamesFor(room.seats)[index]!,
              level: strings.difficulty[seat.level],
            }),
            note: null,
          };
    case "empty":
      return {
        name: format(t.emptySeat, { level: strings.difficulty[room.botLevel] }),
        note: null,
      };
  }
}

/** Bu odada karşılıklı oturanlar eş mi. */
function partneredRoom(room: RoomInfo): boolean {
  return room.game !== "king" && room.seats.length === 4 && (moduleOf(room.game).partnered?.(room.rules, room.seats.length) ?? false);
}

const SIDES = ["right", "across", "left"] as const;

/** Katılan, hangi kurallarla oynayacağını bekleme ekranında görsün. */
function rulesLine(room: RoomInfo): string {
  if (room.game !== "king") return [...quickRules(room.game, room.rules), ...changedRules(room.game, room.rules)].join(" · ") || t.standardRules;
  const n = differingKeys(room.rules).length;
  return n === 0 ? strings.rules.classicName : format(strings.rules.differs, { n });
}

/** Açık oda: yalnız gelenler görünür (boş koltuk yok), son gelen en sonda. */
function Racers({ room, mySeat, onKick }: { room: RoomInfo; mySeat: number; onKick: ((seat: number) => void) | null }) {
  return (
    <ul className={s.racers} data-testid="lobby-seats">
      {room.seats.map((slot, seat) => {
        if (slot.kind !== "human") return null;
        return (
          <li key={seat} className={[s.racer, seat === mySeat ? s.racerMe : "", slot.connected ? "" : s.racerOff].join(" ")}>
            <span className={s.racerFace} aria-hidden="true">
              {slot.name.charAt(0)}
            </span>
            <span className={s.racerText}>
              <span className={s.racerName}>
                <InlineBadge title={seatRating(slot)?.title} />
                {slot.name}
              </span>
              {(seat === mySeat || seat === room.host || !slot.connected) && (
                <span className={s.racerNote}>{[seat === mySeat ? t.you : null, seat === room.host ? t.host : null, slot.connected ? null : t.disconnected].filter(Boolean).join(" · ")}</span>
              )}
            </span>
            {onKick && seat !== mySeat && (
              <button type="button" className={s.racerKick} aria-label={format(t.kickLabel, { name: slot.name })} onClick={() => onKick(seat)}>
                ×
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Oyun başlamadan önce oda: kod, davet, koltuklar, kurucu başlatır. */
export function Lobby({ room, mySeat }: { room: RoomInfo; mySeat: number }) {
  const game = useGameStore();
  const online = useOnlineStore();
  const [copied, setCopied] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [calling, setCalling] = useState(false);
  const lobbyOn = useLobby((st) => st.status === "on");
  const onlineCount = useLobby((st) => st.count);
  const hasEmpty = hasRoomLeft(room);
  const max = openMax(room.game);
  const live = room.game !== "king" && moduleOf(room.game).live !== undefined;
  const gameName = strings.games[room.game].name;
  const isHost = room.host === mySeat;
  const humans = room.seats.filter((x) => x.kind === "human").length;
  const partnered = partneredRoom(room);
  const sideOf = (seat: number) => (room.seats.length === 4 && seat !== mySeat ? t.seatSides[SIDES[(seat - mySeat + 3) % 4]!] : null);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  const invite = async () => {
    const url = inviteLink(room.code, room.game);
    const text = format(t.inviteText, {
      game: gameName,
      code: formatCode(room.code),
    });
    try {
      if (navigator.share) {
        await navigator.share({ title: strings.app.name, text, url });
        return;
      }
    } catch {
      // Paylaşım iptal edildi ya da desteklenmiyor: kopyalamaya geç.
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setCopied(true);
    } catch {
      // Panoya yazılamadı; kod ekranda zaten görünüyor.
    }
  };

  return (
    <main className={f.screen}>
      <ScreenHeader
        title={format(t.lobbyTitle, { code: formatCode(room.code) })}
        subtitle={gameName}
        onBack={() => leaveOnlineScreen(game, online)}
      />

      <div className={s.codeCard}>
        <span className={s.bigCode} aria-label={`${t.codeLabel}: ${room.code.split("").join(" ")}`}>
          {formatCode(room.code)}
        </span>
        <button type="button" className={s.inviteButton} onClick={() => void invite()}>
          <ShareIcon size={30} /> {t.invite}
        </button>
        {copied && (
          <span className={s.status} role="status">
            {t.copied}
          </span>
        )}
        {lobbyOn && hasEmpty && (
          <button type="button" className={s.callButton} onClick={() => setCalling(true)}>
            <FriendsIcon size={22} />
            <span>{strings.lobby.callPlayers}</span>
            {onlineCount !== null && (
              <span className={s.callCount}>
                <span className={s.callDot} aria-hidden="true" />
                {onlineCount} {strings.lobby.countUnit}
              </span>
            )}
          </button>
        )}
      </div>
      {calling && <PlayersSheet onClose={() => setCalling(false)} />}

      <h2 className={f.section}>{max === null ? t.seatsSection : format(t.racers, { n: humans })}</h2>
      {partnered && <p className={f.rowHint}>{t.partnersHint}</p>}
      {max !== null && <Racers room={room} mySeat={mySeat} onKick={isHost ? (seat) => online.getState().kick(seat) : null} />}
      {max === null && <ul className={f.list} data-testid="lobby-seats">
        {room.seats.map((slot, seat) => {
          const line = seatLine(slot, seat, room);
          const side = sideOf(seat);
          return (
            <li key={seat} className={f.row}>
              <span className={s.avatar} aria-hidden="true">
                {slot.kind === "human" ? slot.name.charAt(0) : "·"}
              </span>
              <span className={f.rowText}>
                <span className={slot.kind === "empty" ? s.emptyName : f.rowName}>
                  <InlineBadge title={seatRating(slot)?.title} />
                  {line.name}
                  {seat === mySeat && <span className={s.tag}>{t.you}</span>}
                  {seat === room.host && slot.kind === "human" && <span className={s.tag}>{t.host}</span>}
                </span>
                {(side || line.note) && (
                  <span className={s.seatNote}>
                    {[side, partnered && seat !== mySeat ? (seat === (mySeat + 2) % 4 ? t.partnerTag : t.rivalTag) : null, line.note]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )}
              </span>
              {slot.kind === "empty" && (
                <button type="button" className={f.secondary} onClick={() => online.getState().sit(seat)}>
                  {t.sitHere}
                </button>
              )}
              {isHost && slot.kind === "human" && seat !== mySeat && (
                <button
                  type="button"
                  className={f.secondary}
                  aria-label={format(t.kickLabel, { name: slot.name })}
                  onClick={() => online.getState().kick(seat)}
                >
                  {t.kick}
                </button>
              )}
            </li>
          );
        })}
      </ul>}

      <h2 className={f.section}>{t.settingsSection}</h2>
      <p className={s.summary}>
        {room.game === "king" && (
          <>
            {t.selectionMode}: {room.rules.selectionMode === "naturel" ? strings.newGame.naturel : strings.newGame.secmeli}
            <br />
          </>
        )}
        {strings.rules.title}: {rulesLine(room)}
        {!live && (
          <>
            <br />
            {t.turnTime}: {room.turnSeconds === 0 ? t.noTimer : format(t.seconds, { n: room.turnSeconds })}
          </>
        )}
      </p>

      <div className={s.footer}>
        {isHost ? (
          <button type="button" className={f.primary} onClick={() => online.getState().start()}>
            {t.start}
            <span className={s.buttonHint}>
              {max === null ? format(t.startHint, { humans, bots: room.seats.length - humans }) : humans > 1 ? format(t.startRace, { n: humans }) : t.startAlone}
            </span>
          </button>
        ) : (
          <p className={s.status} role="status">
            {t.waitingHost}
          </p>
        )}
        <button type="button" className={f.secondary} onClick={() => setLeaving(true)}>
          {t.leave}
        </button>
      </div>
      {leaving && (
        <LeaveSheet
          race={max !== null}
          onCancel={() => setLeaving(false)}
          onLeave={() => {
            online.getState().leave();
            game.getState().goTo("menu");
          }}
        />
      )}
    </main>
  );
}
