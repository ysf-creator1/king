import type { RoomInfo } from "@king/protocol";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { MicIcon, MicOffIcon } from "../../components/icons";
import { SwitchRow } from "../../components/Form";
import f from "../../components/Form.module.css";
import { Sheet } from "../../components/Sheet";
import { vibrate } from "../../game/feedback";
import { format, strings } from "../../i18n";
import type { VoiceClip } from "../../online/store";
import { useOnline, useOnlineStore } from "../../online/useOnline";
import { VoicePlayer, VoiceRecorder, canRecord, errorLabel, errorName, loadVoicePrefs, micErrorName, micFailure, micHelpPlatform, requestMicrophone, saveVoicePrefs, type MicResult, type PlayableClip, type VoicePrefs } from "../../online/voice";
import s from "./VoiceButton.module.css";
import { track } from "../../usage/track";

/** "Mikrofon hazır" yazısı bu kadar görünür, sonra panel kapanır (ms). */
const READY_CLOSE_MS = 1200;

const t = strings.voice;
/** Bundan kısa basış dokunuş sayılır: panel açılır, kayıt gönderilmez. */
const TAP_MS = 300;
/** Parmak bu kadar kayarsa kayıt iptal. */
const CANCEL_PX = 70;
const NOTE_MS = 3_500;
const MISSED_MS = 8_000;

function permText(perm: "asking" | MicResult): string {
  switch (perm) {
    case "asking":
      return t.asking;
    case "ok":
      return t.ready;
    case "denied": {
      const platform = micHelpPlatform();
      return platform === "ios" || platform === "safariMac" ? `${t.denied} ${t.safariDeniedHelp} ${t.blockedHelp[platform]}` : t.denied;
    }
    case "failed":
      return t.failed;
    case "missing":
      return t.missing;
    case "unsupported":
      return t.unsupported;
    case "blocked":
      return `${t.blocked} ${t.blockedHelp[micHelpPlatform()]}`;
  }
}

/** Odada benden başka bağlı bir insan var mı (yalnız botlarla sesli sohbet anlamsız). */
function hasOtherHuman(room: RoomInfo | null, mySeat: number | undefined): boolean {
  return room !== null && room.seats.some((slot, seat) => seat !== mySeat && slot.kind === "human" && !slot.away);
}

function nameOf(room: RoomInfo | null, seat: number): string {
  const slot = room?.seats[seat];
  return slot?.kind === "human" ? slot.name : "?";
}

type Mode = "off" | "listen" | "talk";

/**
 * Çevrimiçi masanın üst çubuğunda bas-konuş düğmesi (yalnız masada başka bir insan varken).
 * Kapalı: dokununca açıklama ve "Sesli sohbeti aç". Açık: basılı tut → kaydet, bırak → gönder,
 * parmağı kaydır → iptal; kısa dokunuş → panel (mikrofon, kapatma). Gelen mesajlar sırayla çalar.
 */
export function VoiceButton({ className }: { className: string }) {
  const online = useOnlineStore();
  const room = useOnline((st) => st.room);
  const mySeat = useOnline((st) => st.session?.seat);
  const voiceIn = useOnline((st) => st.voiceIn);
  const rejected = useOnline((st) => st.voiceRejected);
  const [prefs, setPrefsState] = useState<VoicePrefs>(() => loadVoicePrefs());
  const [sheet, setSheet] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [playing, setPlaying] = useState<PlayableClip | null>(null);
  /** Bu sıra numarasına kadarki gelen mesajlar çalındı ya da kapatıldı. */
  const [handledId, setHandledId] = useState(() => voiceIn?.id ?? 0);
  /** Bu masada susturulan oyuncular (mutlak koltuk): sesleri çalmaz, bildirimi de çıkmaz. */
  const [muted, setMuted] = useState<ReadonlySet<number>>(() => new Set());
  const [recordMs, setRecordMs] = useState<number | null>(null);
  /** Paneldeki izin durumu: sorulurken panel açık kalır ve sonucu söyler. */
  const [perm, setPerm] = useState<"asking" | MicResult | null>(null);
  /** Son hatanın adı (teşhis için panelde küçük yazı). */
  const [errName, setErrName] = useState<string | null>(null);

  const recorder = useRef<VoiceRecorder | null>(null);
  const press = useRef<{ x: number; y: number; at: number } | null>(null);
  const pointerHandled = useRef(false);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const player = useRef<VoicePlayer | null>(null);
  player.current ??= new VoicePlayer(setPlaying, () => showNote(t.playFailed));

  const mode: Mode = !prefs.on ? "off" : prefs.mic && canRecord() ? "talk" : "listen";
  const visible = hasOtherHuman(room, mySeat);

  function showNote(text: string) {
    setNote(text);
    if (noteTimer.current !== null) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(null), NOTE_MS);
  }

  const setPrefs = (next: VoicePrefs) => {
    setPrefsState(next);
    saveVoicePrefs(next);
  };

  // Gelen mesaj: açıksa sıraya; kapalıysa "X sesli mesaj gönderdi · Dinle" (bir süre görünür).
  const seen = useRef(voiceIn?.id ?? 0);
  useEffect(() => {
    if (!voiceIn || voiceIn.id <= seen.current) return;
    seen.current = voiceIn.id;
    if (prefs.on && !muted.has(voiceIn.seat)) player.current?.enqueue(voiceIn);
  }, [voiceIn, prefs.on, muted]);
  const missed: VoiceClip | null = !prefs.on && voiceIn !== null && voiceIn.id > handledId && !muted.has(voiceIn.seat) ? voiceIn : null;

  useEffect(() => {
    if (!missed) return;
    const timer = setTimeout(() => setHandledId(missed.id), MISSED_MS);
    return () => clearTimeout(timer);
  }, [missed]);

  const firstRejected = useRef(rejected);
  useEffect(() => {
    if (rejected > firstRejected.current) showNote(t.tooFast);
  }, [rejected]);

  // Kayıt süresi göstergesi.
  useEffect(() => {
    if (recordMs === null) return;
    const timer = setInterval(() => setRecordMs(recorder.current?.elapsed ?? 0), 200);
    return () => clearInterval(timer);
  }, [recordMs === null]); // eslint-disable-line react-hooks/exhaustive-deps

  // Masadan çıkınca çalan ses ve kayıt durur.
  useEffect(
    () => () => {
      player.current?.stop();
      recorder.current?.cancel();
      if (noteTimer.current !== null) clearTimeout(noteTimer.current);
    },
    [],
  );

  if (!visible && !sheet) return null;

  /** İzin penceresini açar ve sonucu panelde gösterir (dokunuşun içinde çağrılmalı). */
  const askMic = () => {
    setPerm("asking");
    setSheet(true);
    void requestMicrophone().then((result) => {
      setPerm(result);
      setErrName(micErrorName());
      track("mikrofon", { sonuc: result, hata: micErrorName()?.split(":")[0] ?? undefined, adim: "izin" });
      // İzin verildiyse "Mikrofon hazır" kısa süre görünür, pencere kendiliğinden kapanır; sorun varsa
      // ne yapılacağı yazılı kalır.
      if (result === "ok") setTimeout(() => setSheet(false), READY_CLOSE_MS);
      setPrefsState((cur) => {
        const next = { on: cur.on, mic: result === "ok" };
        saveVoicePrefs(next);
        return next;
      });
    });
  };

  const turnOn = () => {
    // Dokunuşun içinde: iOS ancak böyle sonraki sesleri kendiliğinden çalar.
    player.current?.unlock();
    if (!canRecord()) {
      setPrefs({ on: true, mic: false });
      setPerm("unsupported");
      return;
    }
    setPrefs({ on: true, mic: true });
    askMic();
  };

  const setMic = (mic: boolean) => {
    setPrefs({ on: true, mic });
    if (mic) askMic();
    else setPerm(null);
  };

  const turnOff = () => {
    player.current?.stop();
    setPerm(null);
    setPrefs({ on: false, mic: prefs.mic });
    setSheet(false);
  };

  const finish = (send: boolean) => {
    const rec = recorder.current;
    recorder.current = null;
    setRecordMs(null);
    if (!rec) return;
    if (!send) {
      rec.cancel();
      return;
    }
    void rec.finish().then((result) => {
      if (typeof result === "object") {
        online.getState().sendVoice(result.audio, result.mime, result.ms);
        track("ses", { sn: Math.round(result.ms / 1000) });
      } else if (result === "short") showNote(t.tooShort);
      else if (result === "tooBig") showNote(t.tooLong);
    });
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (mode !== "talk" || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointerHandled.current = true;
    press.current = { x: e.clientX, y: e.clientY, at: performance.now() };
    const rec = new VoiceRecorder(() => finish(true));
    recorder.current = rec;
    setRecordMs(0);
    vibrate(15);
    rec.start().catch((e: unknown) => {
      if (recorder.current !== rec) return;
      recorder.current = null;
      setRecordMs(null);
      const name = errorName(e);
      const step = rec.failedStep ?? "?";
      const label = errorLabel(e);
      setErrName(`${label} · ${step}`);
      const kind = micFailure(name);
      track("mikrofon", { sonuc: kind, hata: name, adim: step, ileti: label.slice(name.length + 2) || undefined });
      // Yalnız gerçek izin reddinde mikrofon kapanır; kaydedici sorununda izin durur, yeniden denenebilir.
      if (kind === "denied") {
        setPrefs({ on: true, mic: false });
        showNote(t.noMic);
      }
      setPerm(kind);
      setSheet(true);
    });
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const start = press.current;
    if (!start || !recorder.current) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > CANCEL_PX) {
      press.current = null;
      finish(false);
      showNote(t.cancelled);
    }
  };

  const onPointerUp = () => {
    const start = press.current;
    press.current = null;
    if (!start) return;
    if (performance.now() - start.at < TAP_MS) {
      finish(false);
      setSheet(true);
      return;
    }
    finish(true);
  };

  const onPointerCancel = () => {
    press.current = null;
    finish(false);
  };

  const onClick = () => {
    // Fareyle/parmakla basış işlendi; klavye (Enter/Boşluk) paneli açar.
    if (pointerHandled.current) {
      pointerHandled.current = false;
      return;
    }
    setSheet(true);
  };

  const label = mode === "off" ? t.offLabel : mode === "listen" ? t.listenOnlyLabel : t.onLabel;
  const seconds = recordMs === null ? 0 : Math.min(10, Math.floor(recordMs / 1000));

  const overlay =
    recordMs !== null ? (
      <div className={[s.bubble, s.recording].join(" ")} role="status">
        <span className={s.recDot} aria-hidden="true" />
        <span>
          <strong>{format(t.recording, { s: seconds })}</strong>
          <span className={s.sub}>{t.cancelHint}</span>
        </span>
      </div>
    ) : playing ? (
      <button type="button" className={s.bubble} onClick={() => player.current?.skip()} data-testid="voice-playing">
        <span className={s.bars} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <strong>{format(t.speaking, { name: nameOf(room, playing.seat) })}</strong>
      </button>
    ) : missed ? (
      <div className={s.bubble} role="status" data-testid="voice-missed">
        <span>{format(t.missed, { name: nameOf(room, missed.seat) })}</span>
        <button
          type="button"
          className={s.listen}
          onClick={() => {
            player.current?.enqueue(missed);
            setHandledId(missed.id);
          }}
        >
          {t.listen}
        </button>
      </div>
    ) : note ? (
      <div className={s.bubble} role="status">
        <span>{note}</span>
      </div>
    ) : null;

  return (
    <>
      {visible && (
        <button
          type="button"
          className={[className, s.voice].join(" ")}
          data-mode={mode}
          data-recording={recordMs !== null ? "" : undefined}
          aria-label={label}
          title={label}
          data-testid="voice-button"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onContextMenu={(e) => e.preventDefault()}
          onClick={onClick}
        >
          {mode === "off" ? <MicOffIcon size={20} /> : <MicIcon size={20} />}
        </button>
      )}
      {overlay && typeof document !== "undefined" && createPortal(<div className={s.overlay}>{overlay}</div>, document.body)}
      {sheet && (
        <Sheet fixed title={t.title} subtitle={mode === "talk" ? t.holdHint : undefined} onClose={() => setSheet(false)}>
          <p className={s.intro}>{t.intro}</p>
          {prefs.on && perm !== null && (
            <div className={s.perm} role="status" data-testid="voice-perm" data-state={perm}>
              <p>{permText(perm)}</p>
              {perm !== "ok" && perm !== "asking" && errName && <p className={s.errName}>{format(t.errorName, { name: errName })}</p>}
              {(perm === "denied" || perm === "blocked" || perm === "missing" || perm === "failed") && (
                <button type="button" className={f.primary} onClick={askMic}>
                  {t.retry}
                </button>
              )}
            </div>
          )}
          {prefs.on ? (
            <>
              {canRecord() && <SwitchRow id="voice-mic" name={t.micOn} hint={prefs.mic ? undefined : t.micOff} checked={prefs.mic} onChange={setMic} />}
              {room?.seats.map((slot, seat) =>
                seat !== mySeat && slot.kind === "human" ? (
                  <SwitchRow
                    key={seat}
                    id={`voice-seat-${seat}`}
                    name={format(t.listenTo, { name: slot.name })}
                    checked={!muted.has(seat)}
                    onChange={(on) => {
                      const next = new Set(muted);
                      if (on) next.delete(seat);
                      else next.add(seat);
                      setMuted(next);
                      if (!on && playing?.seat === seat) player.current?.skip();
                    }}
                  />
                ) : null,
              )}
              <button type="button" className={[f.secondary, s.sheetButton].join(" ")} onClick={turnOff}>
                {t.turnOff}
              </button>
            </>
          ) : (
            <button
              type="button"
              className={f.primary}
              onClick={turnOn}
            >
              {t.turnOn}
            </button>
          )}
        </Sheet>
      )}
    </>
  );
}
