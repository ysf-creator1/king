import { useState } from "react";
import { Sheet } from "../../components/Sheet";
import { strings } from "../../i18n";
import s from "./Table.module.css";

const t = strings.tableMenu;

export function TableMenu({ onClose, onLeave, onAbandon }: { onClose(): void; onLeave(): void; onAbandon(): void }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <Sheet title={confirm ? t.abandonConfirm : t.title} onClose={onClose}>
      {confirm ? (
        <div className={s.buttonRow}>
          <button type="button" className={s.secondary} onClick={() => setConfirm(false)}>
            {t.cancel}
          </button>
          <button type="button" className={s.danger} onClick={onAbandon}>
            {t.abandonYes}
          </button>
        </div>
      ) : (
        <div className={s.menuList}>
          <button type="button" className={s.menuItem} onClick={onLeave}>
            <span className={s.optionName}>{t.toMenu}</span>
            <span className={s.optionHint}>{t.toMenuHint}</span>
          </button>
          <button type="button" className={s.menuItem} onClick={() => setConfirm(true)}>
            <span className={s.optionName}>{t.abandon}</span>
          </button>
        </div>
      )}
    </Sheet>
  );
}
