import { useEffect, useId, type ReactNode } from "react";
import { strings } from "../i18n";
import s from "./Sheet.module.css";

export interface SheetProps {
  readonly title: ReactNode;
  /** Başlığın solunda (örn. önerilen kartın küçük resmi). */
  readonly leading?: ReactNode;
  readonly subtitle?: string;
  readonly children: ReactNode;
  /** Verilmezse panel kapatılamaz (örn. el sonu özeti bir karar bekler). */
  readonly onClose?: () => void;
  readonly tone?: "dark" | "cream";
}

/** Alttan açılan panel (TASARIM §5: "gerektiğinde açılma"). */
export function Sheet({ title, leading, subtitle, children, onClose, tone = "dark" }: SheetProps) {
  const titleId = useId();
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className={s.layer}>
      {onClose ? (
        <button type="button" className={s.backdrop} aria-label={strings.app.close} onClick={onClose} tabIndex={-1} />
      ) : (
        <div className={s.backdrop} />
      )}
      <section className={[s.sheet, tone === "cream" ? s.cream : ""].join(" ")} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <span className={s.handle} aria-hidden="true" />
        <header className={s.header}>
          {leading}
          <span className={s.titles}>
            <h2 id={titleId} className={s.title}>
              {title}
            </h2>
            {subtitle && <span className={s.subtitle}>{subtitle}</span>}
          </span>
          {onClose && (
            <button type="button" className={s.close} aria-label={strings.app.close} onClick={onClose}>
              ×
            </button>
          )}
        </header>
        {children}
      </section>
    </div>
  );
}
