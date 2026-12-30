/** Ara verme: üst çubuktaki düğme (durdur ya da bot devam etsin) ve oyun durunca masayı örten ekran. */
import type { PauseKind } from "@king/protocol";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { format, strings } from "../i18n";
import ts from "../screens/table/Table.module.css";
import { ExitButton } from "./ExitButton";
import { PauseIcon } from "./icons";
import s from "./Pause.module.css";
import { Sheet } from "./Sheet";

const t = strings.pause;

/** Masanın ara verme durumu ve eylemleri (bilgisayara karşı ve çevrimiçi ortak). */
export interface PauseControl {
  /** Durdurulmuş oyun; `by` durduran oyuncunun adı, null ise ben. Saatler yerel. */
  readonly stopped: { readonly by: string | null; readonly since: number; /** Öbürleri bundan sonra sürdürebilir. */ readonly skipAt: number } | null;
  /** Oyun durdurulabilir mi (kalabalık yarışta hayır: bir kişi herkesi bekletmesin). */
  readonly canStop: boolean;
  pause(how: PauseKind): void;
  resume(): void;
}

export function PauseButton({ className, control, online, race = false }: { className: string; control: PauseControl; online: boolean; /** Yarış: yerine bot oynamaz, kelimeler pas geçilir. */ race?: boolean }) {
  const [asking, setAsking] = useState(false);
  const choose = (how: PauseKind) => {
    setAsking(false);
    control.pause(how);
  };
  return (
    <>
      <button type="button" className={className} aria-label={t.button} onClick={() => setAsking(true)}>
        <PauseIcon size={20} />
      </button>
      {asking && (
        <Sheet title={t.title} onClose={() => setAsking(false)} fixed>
          <div className={ts.menuList}>
            {control.canStop && (
              <button type="button" className={ts.menuItem} onClick={() => choose("stop")}>
                <span className={ts.optionName}>{t.stop}</span>
                <span className={ts.optionHint}>{online ? t.stopHintOnline : t.stopHint}</span>
              </button>
            )}
            <button type="button" className={ts.menuItem} onClick={() => choose("bot")}>
              <span className={ts.optionName}>{race ? t.skip : t.bot}</span>
              <span className={ts.optionHint}>{race ? t.skipHint : t.botHint}</span>
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}

/** Oyun durunca: ortada "Pause", kimin durdurduğu ve ne kadardır beklendiği. Masa görünmez: arada düşünülmesin. */
export function PauseVeil({ control, online, exitText, onExit }: { control: PauseControl; online: boolean; exitText?: string | undefined; onExit(): void }) {
  const { stopped } = control;
  if (stopped === null) return null;
  return createPortal(<Veil stopped={stopped} resume={control.resume} online={online} exitText={exitText} onExit={onExit} />, document.body);
}

function Veil({ stopped, resume, online, exitText, onExit }: { stopped: NonNullable<PauseControl["stopped"]>; resume(): void; online: boolean; exitText: string | undefined; onExit(): void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const seconds = Math.max(0, Math.floor((now - stopped.since) / 1000));
  const mine = stopped.by === null;
  return (
    <div className={s.veil} role="dialog" aria-modal="true" aria-label={t.word} data-testid="pause-veil">
      <div className={s.text}>
        <h2 className={s.word}>{t.word}</h2>
        <p className={s.who}>{mine ? t.byMe : format(t.by, { name: stopped.by! })}</p>
        <p className={s.clock} role="timer" aria-label={t.waited}>
          <b>{Math.floor(seconds / 60)}</b> {t.minutes} <b>{String(seconds % 60).padStart(2, "0")}</b> {t.seconds}
        </p>
      </div>
      <div className={s.actions}>
        {mine ? (
          <button type="button" className={ts.primary} onClick={resume} autoFocus>
            {t.resume}
          </button>
        ) : now >= stopped.skipAt ? (
          <>
            <button type="button" className={ts.primary} onClick={resume}>
              {t.skipWait}
            </button>
            <p className={s.hint}>{format(t.skipWaitHint, { name: stopped.by! })}</p>
          </>
        ) : (
          <p className={s.hint}>{format(t.waiting, { name: stopped.by! })}</p>
        )}
        <ExitButton className={[ts.secondary, s.exit].join(" ")} online={online} text={exitText} label onExit={onExit} />
      </div>
    </div>
  );
}
