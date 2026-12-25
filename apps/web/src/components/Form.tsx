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
export function LinkRow({ icon, name, hint, value, onClick }: { icon?: ReactNode; name: string; hint?: string; value?: ReactNode; onClick(): void }) {
  return (
    <li>
      <button type="button" className={f.rowButton} onClick={onClick}>
        {icon}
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

/** Birden çok seçenek: panelde "hepsi" ve işaretlenen kutular. `picked` boşsa hepsi. */
export function MultiRow({
  name,
  hint,
  options,
  picked,
  allText,
  countText,
  doneText,
  labelOf,
  onChange,
}: {
  name: string;
  hint?: string;
  options: readonly string[];
  picked: readonly string[];
  allText: string;
  /** Birden çok seçiliyken satırda yazan ("3 seçili"). */
  countText: string;
  doneText: string;
  labelOf(option: string): string;
  onChange(next: readonly string[]): void;
}) {
  const [open, setOpen] = useState(false);
  const all = picked.length === 0;
  const toggle = (o: string) => onChange(picked.includes(o) ? picked.filter((x) => x !== o) : [...picked, o]);
  const box = (key: string, label: string, on: boolean, onClick: () => void, wide = false) => (
    <button key={key} type="button" role="checkbox" aria-checked={on} className={[on ? f.choiceOn : f.choice, f.check, wide ? f.wide : ""].join(" ")} onClick={onClick}>
      <span className={f.box} aria-hidden="true" />
      {label}
    </button>
  );
  return (
    <li>
      <button type="button" className={f.rowButton} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className={f.rowText}>
          <span className={f.rowName}>{name}</span>
          {picked.length > 1 && <span className={f.rowHint}>{picked.map(labelOf).join(", ")}</span>}
        </span>
        <span className={f.value}>
          {all ? allText : picked.length === 1 ? labelOf(picked[0]!) : countText}
          <ChevronIcon size={14} />
        </span>
      </button>
      {open && (
        <Sheet fixed title={name} subtitle={hint} onClose={() => setOpen(false)}>
          <div className={f.checks} role="group" aria-label={name}>
            {box("all", allText, all, () => onChange([]), true)}
            {options.map((o) => box(o, labelOf(o), picked.includes(o), () => toggle(o)))}
          </div>
          <div className={f.checksFoot}>
            <button type="button" className={f.primary} onClick={() => setOpen(false)}>
              {doneText}
            </button>
          </div>
        </Sheet>
      )}
    </li>
  );
}

/** Serbest tam sayı: hızlı seçenekler ve − / + ile istenen sayı. */
export function NumberRow({
  name,
  hint,
  presets,
  min,
  max,
  value,
  labelOf,
  text,
  onChange,
}: {
  name: string;
  hint?: string;
  presets: readonly number[];
  min: number;
  max: number;
  value: number;
  labelOf(n: number): string;
  text: { other: string; less: string; more: string; done: string };
  onChange(next: number): void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  const pick = (n: number) => {
    onChange(clamp(n));
    setOpen(false);
  };
  return (
    <li>
      <button
        type="button"
        className={f.rowButton}
        aria-haspopup="dialog"
        onClick={() => {
          setDraft(value);
          setOpen(true);
        }}
      >
        <span className={f.rowText}>
          <span className={f.rowName}>{name}</span>
          {hint && <span className={f.rowHint}>{hint}</span>}
        </span>
        <span className={f.value}>
          {labelOf(value)}
          <ChevronIcon size={14} />
        </span>
      </button>
      {open && (
        <Sheet fixed title={name} subtitle={hint} onClose={() => setOpen(false)}>
          <div className={f.choices} role="radiogroup" aria-label={name}>
            {presets.map((o) => (
              <button key={o} type="button" role="radio" aria-checked={o === value} className={o === value ? f.choiceOn : f.choice} onClick={() => pick(o)}>
                {labelOf(o)}
              </button>
            ))}
          </div>
          <p className={f.section}>{text.other}</p>
          <div className={f.stepper}>
            <button type="button" className={f.stepButton} aria-label={text.less} disabled={draft <= min} onClick={() => setDraft((d) => clamp(d - 1))}>
              −
            </button>
            <input
              className={f.stepInput}
              type="number"
              inputMode="numeric"
              min={min}
              max={max}
              aria-label={name}
              value={Number.isNaN(draft) ? "" : draft}
              onChange={(e) => setDraft(e.target.valueAsNumber)}
              onBlur={() => setDraft((d) => (Number.isNaN(d) ? value : clamp(d)))}
            />
            <button type="button" className={f.stepButton} aria-label={text.more} disabled={draft >= max} onClick={() => setDraft((d) => clamp(d + 1))}>
              +
            </button>
            <button type="button" className={f.stepDone} disabled={Number.isNaN(draft)} onClick={() => pick(draft)}>
              {text.done}
            </button>
          </div>
        </Sheet>
      )}
    </li>
  );
}
