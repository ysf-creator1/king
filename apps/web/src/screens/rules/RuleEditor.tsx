import { CONTRACT_KINDS, isPenalty, type ContractKind, type KingEndsGame, type TableRules } from "@king/engine";
import { useState } from "react";
import { ScreenHeader, SwitchRow, ValueRow, formStyles as f } from "../../components/Form";
import { Sheet } from "../../components/Sheet";
import { CLASSIC_PROFILE_ID, MAX_PROFILE_NAME, MAX_SCORE, classicProfile, differingKeys, findProfile, gameTotal } from "../../game/ruleProfiles";
import { useGame, useGameStore } from "../../game/useGame";
import { format, formatScore, strings } from "../../i18n";
import s from "./Rules.module.css";

const t = strings.rules;
type BoolKey = {
  [K in keyof TableRules]: TableRules[K] extends boolean ? K : never;
}[keyof TableRules];

const FIRST_PENALTY_OPTIONS = [0, 1, 2, 3, 4, 5] as const;
const MAX_PER_PENALTY_OPTIONS = [2, 3, 4] as const;
const KING_OPTIONS: readonly KingEndsGame[] = ["off", 10, 11, 13];

function ScoreTile({ kind, value, onChange }: { kind: ContractKind; value: number; onChange(next: number): void }) {
  // Yazarken taslak; odak gidince kayıtlı değer gösterilir (boş bırakılırsa değişmez).
  const [draft, setDraft] = useState<string | null>(null);
  const penalty = isPenalty(kind);
  return (
    <label className={s.tile}>
      <span className={s.tileName}>{t.scoreLabels[kind]}</span>
      <span className={[s.tileValue, penalty ? s.neg : s.pos].join(" ")}>
        <span aria-hidden="true">{penalty ? "−" : "+"}</span>
        <input
          className={s.tileInput}
          inputMode="numeric"
          pattern="[0-9]*"
          aria-label={format(t.scoreInput, { name: t.scoreLabels[kind] })}
          value={draft ?? String(Math.abs(value))}
          onFocus={(e) => setDraft(e.target.value)}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
            setDraft(digits);
            const n = Number(digits);
            if (digits !== "" && n <= MAX_SCORE) onChange(penalty ? -n : n);
          }}
          onBlur={() => setDraft(null)}
        />
      </span>
    </label>
  );
}

/** Masa kuralları düzenleme (design/screens/09-masa-kurallari.png). */
export function RuleEditor() {
  const store = useGameStore();
  const profiles = useGame((st) => st.ruleProfiles);
  const id = useGame((st) => st.editingProfileId);
  const [openedClassic] = useState(id === CLASSIC_PROFILE_ID);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const actions = store.getState();
  const profile = findProfile(profiles, id, t.classicName) ?? classicProfile(t.classicName);
  const [nameDraft, setNameDraft] = useState<string | null>(null);

  const r = profile.rules;
  const classic = profile.id === CLASSIC_PROFILE_ID;
  const update = (patch: Partial<TableRules>) => {
    setResetDone(false);
    actions.updateRuleProfile(patch);
  };
  const sw = (key: BoolKey) => (
    <SwitchRow key={key} id={`rule-${key}`} name={t.fields[key][0]} hint={t.fields[key][1]} checked={r[key]} onChange={(v) => update({ [key]: v })} />
  );
  const total = gameTotal(r);

  return (
    <main className={f.screen}>
      <ScreenHeader
        title={profile.name}
        onBack={actions.closeScreen}
        action={
          !classic && (
            <button
              type="button"
              className={f.secondary}
              disabled={differingKeys(r).length === 0}
              onClick={() => {
                actions.resetRuleProfile();
                setResetDone(true);
              }}
            >
              {t.reset}
            </button>
          )
        }
      />

      {classic && <p className={s.notice}>{t.classicNotice}</p>}
      {openedClassic && !classic && <p className={s.notice}>{format(t.copiedNotice, { name: profile.name })}</p>}
      {resetDone && (
        <p className={s.notice} role="status">
          {t.resetDone}
        </p>
      )}

      {!classic && (
        <label className={s.nameField}>
          <span className={f.rowHint}>{t.name}</span>
          <input
            className={s.nameInput}
            value={nameDraft ?? profile.name}
            maxLength={MAX_PROFILE_NAME}
            onChange={(e) => {
              setNameDraft(e.target.value);
              actions.renameRuleProfile(e.target.value);
            }}
            onBlur={() => setNameDraft(null)}
          />
        </label>
      )}

      <h2 className={f.section}>{t.sections.order}</h2>
      <ul className={f.list}>
        <ValueRow
          name={t.fields.selectionMode[0]}
          hint={t.fields.selectionMode[1]}
          options={["secmeli", "naturel"] as const}
          value={r.selectionMode}
          labelOf={(o) => t.values[o]}
          onChange={(v) => update({ selectionMode: v })}
        />
        <ValueRow
          name={t.fields.direction[0]}
          hint={t.fields.direction[1]}
          options={["ccw", "cw"] as const}
          value={r.direction}
          labelOf={(o) => t.values[o]}
          shortLabelOf={(o) => t.valuesShort[o]}
          onChange={(v) => update({ direction: v })}
        />
        <ValueRow
          name={t.fields.firstSelector[0]}
          hint={t.fields.firstSelector[1]}
          options={r.firstSelector === "manual" ? (["twoOfDiamonds", "random", "manual"] as const) : (["twoOfDiamonds", "random"] as const)}
          value={r.firstSelector}
          labelOf={(o) => t.values[o]}
          onChange={(v) => update({ firstSelector: v })}
        />
        {r.selectionMode === "secmeli" && (
          <>
            <ValueRow
              name={t.fields.firstHandsPenaltyOnly[0]}
              hint={t.fields.firstHandsPenaltyOnly[1]}
              options={FIRST_PENALTY_OPTIONS.includes(r.firstHandsPenaltyOnly as never) ? FIRST_PENALTY_OPTIONS : [...FIRST_PENALTY_OPTIONS, r.firstHandsPenaltyOnly]}
              value={r.firstHandsPenaltyOnly}
              labelOf={(n) => (n === 0 ? t.values.none : format(t.values.hands, { n }))}
              onChange={(v) => update({ firstHandsPenaltyOnly: v })}
            />
            <ValueRow
              name={t.fields.maxPerPenalty[0]}
              hint={t.fields.maxPerPenalty[1]}
              options={MAX_PER_PENALTY_OPTIONS.includes(r.maxPerPenalty as never) ? MAX_PER_PENALTY_OPTIONS : [...MAX_PER_PENALTY_OPTIONS, r.maxPerPenalty]}
              value={r.maxPerPenalty}
              labelOf={(n) => format(t.values.times, { n })}
              onChange={(v) => update({ maxPerPenalty: v })}
            />
          </>
        )}
        {sw("misdealIfWeakTrumpHand")}
      </ul>
      {r.selectionMode === "naturel" && <p className={f.hint}>{t.naturelOrderNote}</p>}

      <h2 className={f.section}>{t.sections.trump}</h2>
      <ul className={f.list}>
        {sw("trumpMustOvertake")}
        {r.trumpMustOvertake && (
          <ValueRow
            name={t.fields.overtakeScope[0]}
            hint={t.fields.overtakeScope[1]}
            options={["trumpLed", "anyTrump"] as const}
            value={r.overtakeScope}
            labelOf={(o) => t.values[o]}
            onChange={(v) => update({ overtakeScope: v })}
          />
        )}
        {sw("trumpMustRuff")}
        {sw("noTrumpLeadUntilBroken")}
        <ValueRow
          name={t.fields.kingEndsGame[0]}
          hint={t.fields.kingEndsGame[1]}
          options={KING_OPTIONS}
          value={r.kingEndsGame}
          labelOf={(o) => (o === "off" ? t.values.off : format(t.values.hands, { n: o }))}
          onChange={(v) => update({ kingEndsGame: v })}
        />
      </ul>

      <h2 className={f.section}>{t.sections.penalty}</h2>
      <ul className={f.list}>
        {sw("penaltyMustOvertake")}
        {sw("noHeartLeadUntilBroken")}
        {sw("mustDiscardPenaltyWhenVoid")}
        {sw("mustDropPenaltyWhenBeaten")}
        {sw("endWhenPenaltiesGone")}
      </ul>

      <h2 className={f.section}>{t.sections.scores}</h2>
      <div className={s.tiles}>
        {CONTRACT_KINDS.map((k) => (
          <ScoreTile key={k} kind={k} value={r.scores[k]} onChange={(v) => update({ scores: { ...r.scores, [k]: v } })} />
        ))}
        <div className={s.tile}>
          <span className={s.tileName}>{t.total}</span>
          <span className={[s.tileValue, s.totalValue].join(" ")} data-testid="rules-total">
            {total === null ? t.totalVaries : formatScore(total)}
          </span>
        </div>
      </div>
      <p className={f.hint}>{total === null ? t.variesNote : total === 0 ? t.zeroSumNote : format(t.nonZeroNote, { total: formatScore(total) })}</p>

      {!classic && (
        <div className={f.footer}>
          <button type="button" className={s.delete} onClick={() => setConfirmDelete(true)}>
            {t.delete}
          </button>
        </div>
      )}

      {confirmDelete && (
        <Sheet fixed title={format(t.deleteConfirm, { name: profile.name })} onClose={() => setConfirmDelete(false)}>
          <div className={s.confirmRow}>
            <button type="button" className={f.secondary} onClick={() => setConfirmDelete(false)}>
              {t.cancel}
            </button>
            <button type="button" className={s.deleteYes} onClick={() => actions.deleteRuleProfile(profile.id)}>
              {t.deleteYes}
            </button>
          </div>
        </Sheet>
      )}
    </main>
  );
}
