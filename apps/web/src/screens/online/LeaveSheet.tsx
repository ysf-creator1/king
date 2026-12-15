import { Sheet } from "../../components/Sheet";
import { strings } from "../../i18n";
import ts from "../table/Table.module.css";

const t = strings.online;

/** "Odadan çıkılsın mı?" onayı. */
export function LeaveSheet({ onCancel, onLeave }: { onCancel(): void; onLeave(): void }) {
  return (
    <Sheet fixed title={t.leaveConfirm} subtitle={t.leaveHint} onClose={onCancel}>
      <div className={ts.buttonRow}>
        <button type="button" className={ts.secondary} onClick={onCancel}>
          {t.cancel}
        </button>
        <button type="button" className={ts.danger} onClick={onLeave}>
          {t.leaveYes}
        </button>
      </div>
    </Sheet>
  );
}
