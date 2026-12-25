import { useEffect, useRef, useState } from "react";
import { formStyles as f } from "../../components/Form";
import { Sheet } from "../../components/Sheet";
import { captureTable, shrinkPhoto } from "../../feedback/capture";
import { submitNote } from "../../feedback/sync";
import { feedbackStore, useFeedback, type FeedbackKind, type FeedbackNote, type FeedbackOpen, type FeedbackWhere } from "../../feedback/store";
import { GAMES, SECTION_IDS } from "../../games/catalog";
import { MicIcon } from "../../components/icons";
import { strings } from "../../i18n";
import { useOnline } from "../../online/useOnline";
import type { RecordedClip } from "../../online/voice";
import { Dayi } from "./Dayi";
import { ClipRow, clock, RecordingRow, useVoiceNote } from "./VoiceNote";
import s from "./Feedback.module.css";

const t = strings.feedback;
const KINDS: readonly FeedbackKind[] = ["idea", "bug"];

const GENERAL = ["menu", "all", ...SECTION_IDS] as const;

export function whereName(where: FeedbackWhere | null): string {
  if (where === null) return t.general;
  return (t.whereNames as Record<string, string>)[where] ?? (strings.games as Record<string, { name: string }>)[where]?.name ?? t.general;
}

const BulbIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 18h6M10 21.500h4M8.500 15c-2-1.400-3-3.200-3-5.500a6.500 6.500 0 0 1 13 0c0 2.300-1 4.100-3 5.500z" />
  </svg>
);
const ToolIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14.500 6.500a4.500 4.500 0 0 1 5.700-3.300L17.500 6l.5 2 2 .5 2.700-2.700a4.500 4.500 0 0 1-6.200 5.700L8 20a2.500 2.500 0 0 1-3.500-3.500l8.500-8.500z" transform="translate(-1.500 .5)" />
  </svg>
);
const PhotoIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <circle cx="9" cy="10.500" r="1.600" />
    <path d="M4 17l5-4 3 2.500 4-4 4.500 4.500" />
  </svg>
);

/** Uygulamanın her yerinden açılan "Dayı'ya söyle" paneli (App içinde bir kez). */
export function FeedbackLayer() {
  const open = useFeedback((st) => st.open);
  if (!open) return null;
  return open.page === "notes" ? <Notes /> : <Write key={open.where ?? ""} from={open} />;
}

function Write({ from }: { from: FeedbackOpen }) {
  const savedName = useOnline((st) => st.name);
  const [kind, setKind] = useState<FeedbackKind>(from.kind ?? "idea");
  const [where, setWhere] = useState<FeedbackWhere | "">(from.where ?? "");
  const [text, setText] = useState("");
  const [name, setName] = useState(savedName);
  /** Küçültülmüş JPEG (base64). */
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  /** Panel açıldığı andaki masa: yazarken oyun ilerlese de sorun anı gider. */
  const [table] = useState<unknown>(() => (from.crash !== undefined ? { hata: from.crash } : from.atTable ? captureTable() : undefined));
  const [clip, setClip] = useState<RecordedClip | null>(null);
  const voice = useVoiceNote(setClip);
  const [sent, setSent] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const { close, show } = feedbackStore.getState();
  const addPhoto = async (chosen: File) => {
    setPhotoFailed(false);
    try {
      setPhoto(await shrinkPhoto(chosen));
    } catch {
      setPhotoFailed(true);
    }
  };
  const submit = () => {
    void submitNote(
      { kind, where: where === "" ? null : where, text: text.trim(), ...(clip ? { voiceMs: clip.ms } : {}), ...(photo ? { photo: true } : {}) },
      { name: name.trim(), ...(clip ? { voice: { data: clip.audio, mime: clip.mime } } : {}), ...(photo ? { photo } : {}), ...(kind === "bug" && table !== undefined ? { table } : {}) },
    );
    setSent(true);
  };

  if (sent)
    return (
      <Sheet fixed title={t.title} onClose={close}>
        <div className={s.thanks}>
          <Dayi pose="thanks" size={190} />
          <p className={s.thanksTitle}>{t.thanksTitle}</p>
          <p className={s.thanksBody}>{t.thanksWritten}</p>
          <p className={s.thanksBody}>{navigator.onLine === false ? t.offlineBody : t.thanksBody}</p>
        </div>
        <button type="button" className={f.primary} onClick={close}>
          {t.done}
        </button>
        <button type="button" className={s.quiet} onClick={() => show({ page: "notes" })}>
          {t.notes}
        </button>
      </Sheet>
    );

  const recording = voice.state !== "idle";
  const ready = !recording && (text.trim() !== "" || clip !== null || photo !== null);
  return (
    <Sheet fixed title={t.ask[kind]} leading={<Dayi pose={kind === "bug" ? "worried" : "write"} size={76} />} onClose={close}>
      <div className={s.kinds} role="radiogroup" aria-label={t.kindLabel}>
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            className={[s.kind, kind === k ? s.kindOn : ""].join(" ")}
            onClick={() => setKind(k)}
          >
            {k === "idea" ? <BulbIcon /> : <ToolIcon />}
            {t.kinds[k]}
          </button>
        ))}
      </div>

      <label className={s.where}>
        <span>{t.where}</span>
        <select value={where} onChange={(e) => setWhere(e.target.value as FeedbackWhere | "")}>
          <option value="">{t.whereNone}</option>
          <optgroup label={t.whereGeneral}>
            {GENERAL.map((id) => (
              <option key={id} value={id}>
                {t.whereNames[id]}
              </option>
            ))}
          </optgroup>
          {SECTION_IDS.map((section) => (
            <optgroup key={section} label={strings.sections[section]}>
              {GAMES.filter((g) => g.ready && g.section === section).map((g) => (
                <option key={g.id} value={g.id}>
                  {strings.games[g.id].name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>

      <div className={s.paper}>
        <textarea aria-label={t.textLabel} rows={4} maxLength={1000} value={text} placeholder={t.placeholder[kind]} onChange={(e) => setText(e.target.value)} />
        {photo && (
          <button type="button" className={s.photo} aria-label={t.photoRemove} onClick={() => setPhoto(null)}>
            <img src={`data:image/jpeg;base64,${photo}`} alt={t.photoAdded} />
            <span aria-hidden="true">×</span>
          </button>
        )}
      </div>

      {recording ? (
        <RecordingRow ms={voice.ms} onStop={voice.stop} onCancel={voice.cancel} />
      ) : (
        <>
          {clip && <ClipRow clip={clip} onRemove={() => setClip(null)} />}
          <div className={s.extras}>
            {!clip && (
              <button type="button" className={f.secondary} onClick={voice.start}>
                <span className={s.withIcon}>
                  <MicIcon size={20} /> {t.voice}
                </span>
              </button>
            )}
            <button type="button" className={f.secondary} onClick={() => file.current?.click()}>
              <span className={s.withIcon}>
                <PhotoIcon /> {t.photo}
              </span>
            </button>
          </div>
        </>
      )}
      {(voice.error !== null || photoFailed) && (
        <p className={s.table} role="alert">
          {voice.error ?? t.photoFailed}
        </p>
      )}
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => {
          const chosen = e.target.files?.[0];
          // Aynı dosya silinip yeniden seçilebilsin.
          e.target.value = "";
          if (chosen) void addPhoto(chosen);
        }} />
      <input className={s.name} aria-label={t.name} placeholder={t.name} maxLength={16} value={name} onChange={(e) => setName(e.target.value)} />
      <p className={s.table}>
        {kind === "bug" && table !== undefined && `${from.crash !== undefined ? t.crashOn : t.tableOn} `}
        {t.privacy}
      </p>

      <div className={[f.checksFoot, s.foot].join(" ")}>
        <button
          type="button"
          className={f.primary}
          disabled={!ready}
          onClick={submit}
        >
          {ready ? t.send : t.needText}
        </button>
      </div>
    </Sheet>
  );
}

const day = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long" });

function Notes() {
  const notes = useFeedback((st) => st.notes);
  const { close, show, markSeen } = feedbackStore.getState();
  useEffect(() => markSeen, [markSeen]);
  return (
    <Sheet fixed title={t.notes} subtitle={t.notesHint} leading={<Dayi pose="write" size={64} />} onClose={close}>
      {notes.length === 0 && <p className={f.hint}>{t.notesEmpty}</p>}
      <ul className={s.notes}>
        {notes.map((n) => (
          <NoteCard key={n.id} note={n} />
        ))}
      </ul>
      <button type="button" className={f.primary} onClick={() => show({ page: "write" })}>
        {t.more}
      </button>
    </Sheet>
  );
}

export function NoteCard({ note }: { note: FeedbackNote }) {
  return (
    <li className={s.note}>
      <p className={s.noteMeta}>
        {[whereName(note.where), day.format(note.at)].join(" · ")}
        <span className={s.stamp} data-status={note.status}>
          {t.status[note.status]}
        </span>
      </p>
      <p className={s.noteText}>{note.text || (note.voiceMs !== undefined ? `${t.voiceClip}, ${clock(note.voiceMs)}` : t.photoAdded)}</p>
      {note.reply && (
        <p className={s.reply}>
          <b>{t.reply}:</b> {note.reply}
        </p>
      )}
    </li>
  );
}
