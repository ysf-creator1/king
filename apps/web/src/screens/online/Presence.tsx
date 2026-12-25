import type { InviteInfo } from "@king/protocol";
import { useEffect, useState, type ReactNode } from "react";
import { MailIcon } from "../../components/icons";
import { Sheet } from "../../components/Sheet";
import { playSound, vibrate } from "../../game/feedback";
import { useGame, useGameStore } from "../../game/useGame";
import { answersOf, feedbackStore, newsOf, useFeedback, type FeedbackNote } from "../../feedback/store";
import { format, strings } from "../../i18n";
import { displayName } from "../../online/lobby";
import { acceptInvite, acceptLeavesGame, isPlaying } from "../../online/lobbyLink";
import { useLobby, useLobbyStore } from "../../online/useLobby";
import { useOnline, useOnlineStore } from "../../online/useOnline";
import { NoteCard } from "../feedback/FeedbackSheet";
import ts from "../table/Table.module.css";
import { PlayersSheet } from "./PlayersSheet";
import s from "./Players.module.css";

const t = strings.lobby;
/** Davet kartı bu süre sonra kendiliğinden davet kutusuna iner. */
const CARD_MS = 20_000;

/**
 * Ana ekranın sağ üstü: lobiye bağlıyken "● 12 çevrimiçi" (dokununca liste). Bağlanırken, bağlantı
 * başka sekmeye geçmişken ya da sürüm eskiyken soluk durum düğmesi; "Çevrimiçi görün" kapalıyken
 * ya da internetsizken görünmez.
 */
export function PresenceChip() {
  const status = useLobby((st) => st.status);
  const count = useLobby((st) => st.count);
  const problem = useLobby((st) => st.problem);
  const lobby = useLobbyStore();
  const [open, setOpen] = useState(false);
  if (status === "connecting") return <ChipState label={t.chipConnectingLabel} text={t.chipConnecting} />;
  if (status === "off" && problem === "replaced") return <ChipState label={t.chipElsewhereLabel} text={t.chipElsewhere} onClick={() => lobby.getState().resume()} />;
  if (status === "off" && problem === "version") return <ChipState label={t.chipVersionLabel} text={t.chipVersion} />;
  if (status !== "on" || count === null) return null;
  return (
    <>
      <button type="button" className={s.chip} aria-label={format(t.countLabel, { n: count })} onClick={() => setOpen(true)}>
        <span className={s.chipCount}>
          <span className={s.dot} aria-hidden="true" />
          {count}
        </span>{" "}
        <span className={s.chipLabel}>{t.countUnit}</span>
      </button>
      {open && <PlayersSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function ChipState({ label, text, onClick }: { label: string; text: string; onClick?: () => void }) {
  const body = (
    <>
      <span className={s.chipCount}>
        <span className={[s.dot, s.dotOff].join(" ")} aria-hidden="true" />
      </span>{" "}
      <span className={s.chipLabel}>{text}</span>
    </>
  );
  return onClick ? (
    <button type="button" className={[s.chip, s.chipMuted].join(" ")} aria-label={label} onClick={onClick}>
      {body}
    </button>
  ) : (
    <span className={[s.chip, s.chipMuted].join(" ")} role="status" aria-label={label}>
      {body}
    </span>
  );
}

const senderOf = (invite: InviteInfo) => displayName(invite.from, t.anonymous);
const gameOf = (invite: InviteInfo) => strings.games[invite.game].name;

/** Daveti kabul etmenin tek yolu: çevrimiçi oyun sürüyorsa önce sorar (dönen panel onu gösterir). */
function useAccept(): { accept(invite: InviteInfo): void; question: ReactNode } {
  const game = useGameStore();
  const online = useOnlineStore();
  const lobby = useLobbyStore();
  const [asking, setAsking] = useState<InviteInfo | null>(null);
  const accept = (invite: InviteInfo) => {
    if (acceptLeavesGame(online)) setAsking(invite);
    else acceptInvite(invite, game, online, lobby);
  };
  const question = asking && (
    <Sheet fixed title={t.leaveTitle} subtitle={format(t.leaveHint, { name: senderOf(asking), game: gameOf(asking) })} onClose={() => setAsking(null)}>
      <div className={ts.buttonRow}>
        <button type="button" className={ts.secondary} onClick={() => setAsking(null)}>
          {t.leaveNo}
        </button>
        <button type="button" className={ts.danger} onClick={() => {
            setAsking(null);
            acceptInvite(asking, game, online, lobby);
          }}>
          {t.leaveYes}
        </button>
      </div>
    </Sheet>
  );
  return { accept, question };
}

/**
 * Davet kutusu: mektup simgesi ve bekleyen davet sayısı. Ana ekranda lobiye bağlıyken hep, masada
 * yalnız davet varken görünür (oyunun önüne hiçbir şey açılmaz). Ana ekranda Dayı'dan gelen haberler de
 * burada: yeni haber varken zarf altın rengi olur (internetsizken de görünür).
 */
export function MailButton({ className, onlyWithMail = false }: { className: string | undefined; onlyWithMail?: boolean }) {
  const lobby = useLobbyStore();
  const on = useLobby((st) => st.status === "on");
  const incoming = useLobby((st) => st.incoming);
  const [open, setOpen] = useState(false);
  const { accept, question } = useAccept();
  const fresh = useFeedback((st) => !onlyWithMail && newsOf(st.notes) !== null);
  const hasAnswers = useFeedback((st) => !onlyWithMail && answersOf(st.notes).length > 0);
  /** Kutu açılınca haberler görülmüş sayılır; liste kapanana kadar aynı kalır. */
  const [answers, setAnswers] = useState<readonly FeedbackNote[]>([]);
  if (!open && question === null && (onlyWithMail ? incoming.length === 0 : !on && !hasAnswers)) return null;
  const count = incoming.length;
  return (
    <>
      <button
        type="button"
        className={[className, s.mail, fresh ? s.mailNews : ""].join(" ")}
        aria-label={[count > 0 ? format(t.mailboxLabel, { n: count }) : t.mailbox, ...(fresh ? [strings.feedback.mailLabel] : [])].join(", ")}
        onClick={() => {
          lobby.getState().markSeen(incoming.map((i) => i.invite.id));
          if (!onlyWithMail) {
            setAnswers(answersOf(feedbackStore.getState().notes));
            if (fresh) feedbackStore.getState().markSeen();
          }
          setOpen(true);
        }}
      >
        <MailIcon size={24} />
        {count > 0 && (
          <span className={s.badge} aria-hidden="true">
            {count}
          </span>
        )}
      </button>
      {open && (
        <Sheet fixed title={answers.length > 0 ? t.mailboxAll : t.mailbox} {...(answers.length === 0 ? { subtitle: t.mailboxHint } : {})} onClose={() => setOpen(false)}>
          {answers.length > 0 && (
            <>
              <h3 className={s.mailSection}>{strings.feedback.mailTitle}</h3>
              <ul className={s.mailList}>
                {answers.map((n) => (
                  <NoteCard key={n.id} note={n} />
                ))}
              </ul>
              <h3 className={s.mailSection}>{t.mailboxInvites}</h3>
            </>
          )}
          {count === 0 ? (
            <p className={s.note}>{t.mailboxEmpty}</p>
          ) : (
            <ul className={s.mailList}>
              {incoming.map(({ invite, expiresAt }) => (
                <MailRow
                  key={invite.id}
                  invite={invite}
                  expiresAt={expiresAt}
                  onAccept={() => {
                    setOpen(false);
                    accept(invite);
                  }}
                  onDecline={() => lobby.getState().reply(invite.id, false)}
                />
              ))}
            </ul>
          )}
        </Sheet>
      )}
      {question}
    </>
  );
}

function MailRow({ invite, expiresAt, onAccept, onDecline }: { invite: InviteInfo; expiresAt: number; onAccept(): void; onDecline(): void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(id);
  }, []);
  const name = senderOf(invite);
  const minutes = Math.max(1, Math.ceil((expiresAt - now) / 60_000));
  return (
    <li className={s.mailRow}>
      <span className={s.mailName}>{name}</span>
      <span className={s.mailHint}>{format(t.inviteLine, { game: gameOf(invite), minutes })}</span>
      <span className={s.mailButtons}>
        <button type="button" className={s.mailDecline} aria-label={`${t.decline}: ${name}`} onClick={onDecline}>
          {t.decline}
        </button>
        <button type="button" className={s.mailAccept} aria-label={`${t.accept}: ${name}`} onClick={onAccept}>
          {t.accept}
        </button>
      </span>
    </li>
  );
}

/**
 * Gelen davet kartı: oyunda değilken ekranın üstünde, her davet bir kez. "Sonra bak" denince ya da
 * 20 saniye sonra davet kutusuna iner. Oyundayken kart açılmaz; ses, titreşim ve mektup simgesi uyarır.
 */
export function InviteBanner() {
  const lobby = useLobbyStore();
  const busyOffline = useGame((st) => st.session !== null && st.session.state.phase !== "gameOver");
  const online = useOnlineStore();
  const game = useGameStore();
  useOnline((st) => st.game !== null && st.room?.phase === "playing");
  const playing = busyOffline || isPlaying(game.getState(), online.getState());
  const latest = useLobby((st) => st.incoming.at(-1)?.invite.id);
  const first = useLobby((st) => st.incoming.find((i) => !st.seen.includes(i.invite.id)) ?? null);
  const sound = useGame((st) => st.settings.sound);
  const vibration = useGame((st) => st.settings.vibration);
  const { accept, question } = useAccept();

  useEffect(() => {
    if (latest === undefined) return;
    if (sound) playSound("turn");
    if (vibration) vibrate([60, 80, 60]);
    // Yalnız yeni davet geldiğinde.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest]);

  const shown = playing ? undefined : first?.invite.id;
  useEffect(() => {
    if (shown === undefined) return;
    const id = setTimeout(() => lobby.getState().markSeen([shown]), CARD_MS);
    return () => clearTimeout(id);
  }, [shown, lobby]);

  if (first === null || playing) return question;
  const { invite } = first;
  return (
    <>
      <section className={s.banner} role="alertdialog" aria-labelledby="invite-title">
        <p id="invite-title" className={s.bannerTitle}>
          {format(t.invitedTitle, { name: senderOf(invite), game: gameOf(invite) })}
        </p>
        <div className={s.bannerButtons}>
          <button type="button" className={s.decline} onClick={() => lobby.getState().reply(invite.id, false)}>
            {t.decline}
          </button>
          <button type="button" className={s.accept} onClick={() => accept(invite)}>
            {t.accept}
          </button>
        </div>
        <button type="button" className={s.later} onClick={() => lobby.getState().markSeen([invite.id])}>
          {t.later}
        </button>
      </section>
      {question}
    </>
  );
}
