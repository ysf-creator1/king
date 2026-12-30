import { useState } from "react";
import { strings } from "../i18n";
import t from "../screens/table/Table.module.css";
import { ExitIcon } from "./icons";
import { Sheet } from "./Sheet";

const e = strings.exitGame;

/** Üst çubuktaki çıkış düğmesi: dokununca onay sorulur, "Çık" denince `onExit` çağrılır. */
export function ExitButton({ className, online = false, text, label = false, onExit }: { className: string | undefined; online?: boolean; /** Onay metni; yoksa olağan. */ text?: string | undefined; /** Simge yerine yazılı düğme. */ label?: boolean; onExit(): void }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" data-exit={label ? undefined : true} className={className} aria-label={e.button} onClick={() => setAsking(true)}>
        {label ? e.button : <ExitIcon size={20} />}
      </button>
      {asking && (
        <Sheet title={e.title} onClose={() => setAsking(false)} fixed>
          <p className={t.sheetText}>{text ?? (online ? e.online : e.saved)}</p>
          <div className={t.buttonRow}>
            <button type="button" className={t.secondary} onClick={() => setAsking(false)}>
              {e.cancel}
            </button>
            <button
              type="button"
              className={t.danger}
              onClick={() => {
                setAsking(false);
                onExit();
              }}
            >
              {e.yes}
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}
