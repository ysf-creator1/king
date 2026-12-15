import { useState, type ReactNode } from "react";
import { BackIcon, ChevronIcon } from "./icons";
import { Sheet } from "./Sheet";
import { strings } from "../i18n";
import f from "./Form.module.css";

export { f as formStyles };

export function ScreenHeader({ title, subtitle, onBack, action }: { title: string; subtitle?: string; onBack(): void; action?: ReactNode }) {
  return (
    <header className={f.header}>
      <button type="button" className={f.back} aria-label={strings.app.back} onClick={onBack}>
        <BackIcon size={22} />
      </button>
      <div className={f.headerText}>
        <h1 className={f.title}>{title}</h1>
        {subtitle && <span className={f.subtitle}>{subtitle}</span>}
      </div>
      {action}
    </header>
  );
}

/** Açık/kapalı satırı: ad, açıklama ve anahtar (role="switch"). */
export function SwitchRow({ id, name, hint, checked, onChange }: { id: string; name: string; hint?: string; checked: boolean; onChange(next: boolean): void }) {
  return (
    <li className={f.row}>
      <span className={f.rowText}>
        <span className={f.rowName} id={`${id}-name`}>
          {name}
        </span>
        {hint && (
          <span className={f.rowHint} id={`${id}-hint`}>
            {hint}
          </span>
        )}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-name`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={checked ? f.switchOn : f.switch}
        onClick={() => onChange(!checked)}
      >
        <span className={f.knob} />
      </button>
    </li>
  );
}

/** Başka ekrana giden satır: ad, açıklama, değer ve ok. */
export function LinkRow({ name, hint, value, onClick }: { name: string; hint?: string; value?: ReactNode; onClick(): void }) {
  return (
    <li>
      <button type="button" className={f.rowButton} onClick={onClick}>
        <span className={f.rowText}>
          <span className={f.rowName}>{name}</span>
          {hint && <span className={f.rowHint}>{hint}</span>}
        </span>
        {value !== undefined && <span className={f.value}>{value}</span>}
        <ChevronIcon size={18} />
      </button>
    </li>
  );
}

/** Seçeneklerden biri (role="radiogroup"). */
export function Segmented<T extends string>({
  id,
  label,
  options,
  value,
  labelOf,
  ariaLabelOf,
  onChange,
  hint,
}: {
  id: string;
  label: string;
  options: readonly T[];
  value: T;
  labelOf(option: T): string;
  ariaLabelOf?: (option: T) => string;
  onChange(next: T): void;
  hint?: string;
}) {
  return (
    <li className={f.field}>
      <span className={f.rowName} id={`${id}-label`}>
        {label}
      </span>
      <div className={f.segment} role="radiogroup" aria-labelledby={`${id}-label`}>
        {options.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={value === o}
            aria-label={ariaLabelOf?.(o)}
            className={value === o ? f.segOn : f.seg}
            onClick={() => onChange(o)}
          >
            {labelOf(o)}
          </button>
        ))}
      </div>
      {hint && <span className={f.rowHint}>{hint}</span>}
    </li>
  );
}

/** Değer satırı (tasarım 09: "Seçmeli ›", "2 kez ›"): dokununca alttan seçenek paneli açılır. */
export function ValueRow<T extends string | number>({
  name,
  hint,
  options,
  value,
  labelOf,
  shortLabelOf,
  onChange,
}: {
  name: string;
  hint?: string;
  options: readonly T[];
  value: T;
  labelOf(option: T): string;
  shortLabelOf?: (option: T) => string;
  onChange(next: T): void;
}) {
  const [open, setOpen] = useState(false);
  const short = shortLabelOf ?? labelOf;
  return (
    <li>
      <button type="button" className={f.rowButton} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className={f.rowText}>
          <span className={f.rowName}>{name}</span>
          {hint && <span className={f.rowHint}>{hint}</span>}
        </span>
        <span className={f.value}>
          {short(value)}
          <ChevronIcon size={14} />
        </span>
      </button>
      {open && (
        <Sheet fixed title={name} subtitle={hint} onClose={() => setOpen(false)}>
          <div className={f.choices} role="radiogroup" aria-label={name}>
            {options.map((o) => (
              <button
                key={String(o)}
                type="button"
                role="radio"
                aria-checked={o === value}
                className={o === value ? f.choiceOn : f.choice}
                onClick={() => {
                  onChange(o);
                  setOpen(false);
                }}
              >
                {labelOf(o)}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </li>
  );
}
