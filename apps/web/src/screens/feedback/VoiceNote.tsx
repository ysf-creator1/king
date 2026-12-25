import { useEffect, useRef, useState } from "react";
import { MicIcon, PlayIcon } from "../../components/icons";
import { strings } from "../../i18n";
import { base64ToBytes, errorName, micFailure, VoiceRecorder, type RecordedClip } from "../../online/voice";
import s from "./Feedback.module.css";

const t = strings.feedback;
/** En uzun sesli not; bazı iPhone'lar hız isteğini saymaz, boy sınırı ona göre geniş. */
export const NOTE_VOICE = { ms: 60_000, chars: 2_000_000 } as const;

export const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

export type Recording = "idle" | "starting" | "on";

/** Mikrofon kaydı: dokun-başlat, "Bitir" ya da süre dolunca durur. */
export function useVoiceNote(onClip: (clip: RecordedClip) => void) {
  const [state, setState] = useState<Recording>("idle");
  const [ms, setMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<VoiceRecorder | null>(null);
  useEffect(() => () => recorder.current?.cancel(), []);
  useEffect(() => {
    if (state !== "on") return;
    const id = setInterval(() => setMs(recorder.current?.elapsed ?? 0), 200);
    return () => clearInterval(id);
  }, [state]);

  const stop = async () => {
    const result = await recorder.current?.finish();
    recorder.current = null;
    setState("idle");
    if (typeof result === "object") onClip(result);
    else if (result !== "short" && result !== "cancelled") setError(t.voiceFailed);
  };
  const start = async () => {
    setError(null);
    setMs(0);
    setState("starting");
    const rec = new VoiceRecorder(() => void stop(), NOTE_VOICE);
    recorder.current = rec;
    try {
      await rec.start();
      if (recorder.current === rec) setState("on");
    } catch (e) {
      recorder.current = null;
      setState("idle");
      setError(micFailure(errorName(e)) === "denied" ? t.voiceDenied : t.voiceFailed);
    }
  };
  const cancel = () => {
    recorder.current?.cancel();
    recorder.current = null;
    setState("idle");
  };
  return { state, ms, error, start: () => void start(), stop: () => void stop(), cancel };
}

export function RecordingRow({ ms, onStop, onCancel }: { ms: number; onStop(): void; onCancel(): void }) {
  return (
    <div className={s.recording}>
      <span className={s.recDot} aria-hidden="true" />
      <span className={s.recText} role="status">
        {t.voiceRecording}
      </span>
      <span className={s.recTime}>{clock(ms)}</span>
      <button type="button" className={s.recCancel} onClick={onCancel}>
        {t.voiceCancel}
      </button>
      <button type="button" className={s.recStop} onClick={onStop}>
        {t.voiceStop}
      </button>
    </div>
  );
}

/** Kaydedilen ses: dinle ya da sil. */
export function ClipRow({ clip, onRemove }: { clip: RecordedClip; onRemove(): void }) {
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([base64ToBytes(clip.audio)], { type: clip.mime }));
    const el = new Audio(url);
    el.ontimeupdate = () => setAt(el.currentTime * 1000);
    el.onended = () => {
      setPlaying(false);
      setAt(0);
    };
    audio.current = el;
    return () => {
      el.pause();
      URL.revokeObjectURL(url);
    };
  }, [clip]);
  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (playing) el.pause();
    else el.play().catch(() => setPlaying(false));
    setPlaying(!playing);
  };
  return (
    <div className={s.clip}>
      <button type="button" className={s.clipPlay} aria-label={playing ? t.voicePause : t.voicePlay} onClick={toggle}>
        {playing ? <span className={s.pause} aria-hidden="true" /> : <PlayIcon size={20} />}
      </button>
      <span className={s.clipBody}>
        <span className={s.clipName}>
          <MicIcon size={16} /> {t.voiceClip}
        </span>
        <span className={s.clipBar}>
          <span style={{ width: `${Math.min(100, (at / clip.ms) * 100)}%` }} />
        </span>
      </span>
      <span className={s.recTime}>{clock(playing ? at : clip.ms)}</span>
      <button type="button" className={s.clipRemove} aria-label={t.voiceRemove} onClick={onRemove}>
        <span aria-hidden="true">×</span>
      </button>
    </div>
  );
}
