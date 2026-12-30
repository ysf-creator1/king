import { strings } from "../i18n";
import s from "./Pause.module.css";

/** Yerine bilgisayar oynarken masanın üstünde: neden ve "Masaya dön". */
export function RestBanner({ text, onBack }: { text: string; onBack(): void }) {
  return (
    <div className={s.banner} role="status" data-testid="idle-banner">
      <span>{text}</span>
      <button type="button" onClick={onBack}>
        {strings.online.backToTable}
      </button>
    </div>
  );
}
