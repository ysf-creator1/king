import type { RoomInfo } from "@king/protocol";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { playSound, vibrate } from "../../game/feedback";
import { useGame } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { openMax } from "../../online/lobbyLink";
import { rematchInfo, type RematchInfo } from "../../online/rematch";
import { useOnline, useOnlineStore } from "../../online/useOnline";
import { Delta, RatingResult } from "../rating/Rating";
import s from "./Rematch.module.css";

const t = strings.online.rematch;

/** Bundan kalabalıkta oyuncular tek tek değil sayıyla gösterilir. */
const FACES = 6;
/** Uzun listede ilk iki ad, sonra "ve 12 kişi". */
const shortList = (names: readonly string[]) => (names.length <= 3 ? names.join(", ") : format(strings.online.andMore, { names: names.slice(0, 2).join(", "), n: names.length - 2 }));

export interface RematchPanelProps {
  readonly room: RoomInfo;
  readonly mySeat: number;
  /** Mutlak koltuk sırasıyla adlar. */
  readonly names: readonly string[];
  /** Biten maçın kazananları (mutlak koltuklar): kaybeden "rövanş", kazanan "bir maç daha" ister. */
  readonly winners: readonly number[];
  onLeave(): void;
}

/** `at` anına kalan saniye; yoksa null. */
function useSecondsTo(at: number | null): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(at === null ? null : Math.max(0, Math.ceil((at - Date.now()) / 1000)));
    tick();
    if (at === null) return;
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [at]);
  return left;
}

/** Başkası isteyince çan ve kısa titreşim, maç başlarken üç notalı ses. */
function useRematchCues({ step, wanting }: RematchInfo): void {
  const sound = useGame((st) => st.settings.sound);
  const vibration = useGame((st) => st.settings.vibration);
  const seen = useRef("");
  const key = step === "starting" ? "start" : step === "asked" ? `asked-${wanting.length}` : "";
  useEffect(() => {
    if (key === seen.current) return;
    seen.current = key;
    if (key === "") return;
    if (sound) playSound(key === "start" ? "big" : "turn");
    if (vibration) vibrate(key === "start" ? 40 : [50, 70, 50]);
  }, [key, sound, vibration]);
}

/**
 * Çevrimiçi oyun sonu: aynı kişilerle bir maç daha. Kurucu ayrıcalığı yok; herkeste aynı düğme vardır,
 * kimin kabul ettiği görünür, hepsi kabul edince maç kendiliğinden başlar.
 */
export function RematchPanel({ room, mySeat, names, winners, onLeave }: RematchPanelProps) {
  const online = useOnlineStore();
  const at = useOnline((st) => st.rematchAt);
  const seconds = useSecondsTo(at);
  const info = rematchInfo(room, mySeat);
  useRematchCues(info);
  const { step, seats, wanting, deciding, missing } = info;
  const list = (who: readonly number[]) => shortList(who.map((seat) => names[seat]!));
  const race = openMax(room.game) !== null;
  const others = [...wanting, ...deciding];
  const lost = winners.length > 0 && !winners.includes(mySeat);
  const joining = at !== null && step !== "starting";

  let title: string = others.length === 1 ? format(t.titleOne, { name: names[others[0]!]! }) : t.titleMany;
  let hint: string = others.length === 1 ? t.hint : t.hintMany;
  if (step === "asked") {
    const revenge = winners.length > 0 && wanting.every((seat) => !winners.includes(seat));
    title = format(revenge ? t.wantsRevenge : t.wantsMore, { names: list(wanting) });
    hint = joining ? (race ? t.joinHintRace : t.joinHint) : deciding.length === 0 ? t.wantsHint : t.hintMany;
  } else if (step === "waiting") {
    title = t.sent;
    hint = format(joining ? (race ? t.joinWaitRace : t.joinWait) : t.sentHint, { names: list(deciding) });
  } else if (step === "alone" && missing.length > 0) {
    const allLeft = missing.every((seat) => seats[seat] === "gone");
    title = format(allLeft ? t.left : t.offline, { names: list(missing) });
    hint = allLeft ? t.aloneHint : `${t.offlineHint} ${t.aloneHint}`;
  } else if (step === "alone") {
    hint = "";
  }
  if (joining && seconds !== null) title = format(t.joinTitle, { n: seconds });

  const label = step === "asked" ? t.accept : step === "alone" ? (missing.length > 0 ? t.withBots : t.again) : lost ? t.ask : t.again;
  const ask = () => online.getState().rematch();

  return (
    <section className={s.panel} data-step={step} data-testid="rematch" aria-label={t.label}>
      {room.changes?.[mySeat] && <RatingResult change={room.changes[mySeat]} />}
      {room.seats.length > FACES ? (
        <p className={s.crowd}>
          <b>{format(t.crowdReady, { n: info.seats.filter((x) => x === "ready").length, total: info.seats.filter((x) => x === "ready" || x === "deciding").length })}</b> {t.crowdReadyHint}
        </p>
      ) : (
        <Seats room={room} mySeat={mySeat} names={names} info={info} />
      )}
      <p className={s.words} role="status">
        <b>{title}</b>
        {hint && <span>{hint}</span>}
      </p>
      <div className={s.buttons}>
        <button type="button" className={s.leave} onClick={onLeave}>
          {t.leave}
        </button>
        {step === "waiting" || step === "starting" ? (
          <span className={s.waiting}>
            {t.waiting}
            <i aria-hidden="true" />
          </span>
        ) : (
          <button type="button" className={s.ask} onClick={ask}>
            {label}
          </button>
        )}
      </div>
      {step === "starting" && <Versus room={room} mySeat={mySeat} names={names} next={info.next} />}
    </section>
  );
}

const initial = (name: string) => name.charAt(0);

/** Masadakiler yan yana: adı, galibiyeti ve cevabı. İki kişide ortada büyük skor. */
function Seats({ room, mySeat, names, info }: { room: RoomInfo; mySeat: number; names: readonly string[]; info: RematchInfo }) {
  const wins = room.series ?? [];
  const duel = room.seats.length === 2;
  const order = room.seats.map((_, i) => (mySeat + i) % room.seats.length);
  /** "Haşmet · YZ" dar yerde kesilmesin: yapay zekâ olduğu altında yazar. */
  const shortName = (seat: number) => (seat === mySeat ? t.you : info.seats[seat] === "bot" ? names[seat]!.split(" · ")[0] : names[seat]);
  const note = (seat: number) => {
    const state = info.seats[seat]!;
    if (state === "bot") return t.bot;
    if (seat === mySeat && state === "deciding") return "";
    return { ready: t.ready, deciding: t.deciding, gone: t.gone, away: t.away }[state];
  };
  const tile = (seat: number) => (
    <li key={seat} className={s.seat} data-state={info.seats[seat]}>
      <span className={s.face} aria-hidden="true">
        {initial(names[seat]!)}
      </span>
      <span className={s.name}>{shortName(seat)}</span>
      {seat !== mySeat && room.changes?.[seat] && <Delta n={room.changes[seat].delta} />}
      {!duel && <span className={s.wins}>{format(t.wins, { n: wins[seat] ?? 0 })}</span>}
      <span className={s.state}>{note(seat)}</span>
    </li>
  );
  return (
    <ul className={s.seats} data-duel={duel || undefined}>
      {tile(order[0]!)}
      {duel && (
        <li className={s.score}>
          <span className={s.srOnly}>{t.scoreLabel} </span>
          {wins[order[0]!] ?? 0} – {wins[order[1]!] ?? 0}
        </li>
      )}
      {order.slice(1).map(tile)}
    </ul>
  );
}

/** Herkes kabul etti: oyuncular iki yandan gelir, ortada "2. maç"; sunucu bu sırada yeni maçı kurar. */
function Versus({ room, mySeat, names, next }: { room: RoomInfo; mySeat: number; names: readonly string[]; next: number }) {
  const order = room.seats.map((_, i) => (mySeat + i) % room.seats.length);
  if (order.length > FACES) order.length = 0;
  const half = Math.floor(order.length / 2);
  const side = (seats: readonly number[], className: string | undefined) => (
    <span className={[s.side, className].join(" ")}>
      {seats.map((seat) => (
        <span key={seat} className={s.fighter}>
          <span className={s.bigFace}>{initial(names[seat]!)}</span>
          <span>{seat === mySeat ? t.you : names[seat]}</span>
        </span>
      ))}
    </span>
  );
  return createPortal(
    <div className={s.versus} role="status" data-testid="rematch-starting">
      {side(order.slice(0, half), s.fromLeft)}
      <span className={s.match}>
        <b>{format(t.starting, { n: next })}</b>
        <span>{t.startingSub}</span>
      </span>
      {side(order.slice(half), s.fromRight)}
    </div>,
    document.body,
  );
}
