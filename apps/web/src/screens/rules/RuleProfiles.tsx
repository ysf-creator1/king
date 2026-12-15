import { ScreenHeader, formStyles as f } from "../../components/Form";
import { ChevronIcon, PlusIcon } from "../../components/icons";
import { CLASSIC_PROFILE_ID, MAX_PROFILES, canCreate, classicProfile, differingKeys, type RuleProfile } from "../../game/ruleProfiles";
import { useGame, useGameStore } from "../../game/useGame";
import { format, strings } from "../../i18n";
import s from "./Rules.module.css";

const t = strings.rules;

export function profileSummary(profile: RuleProfile): string {
  if (profile.id === CLASSIC_PROFILE_ID) return t.classicHint;
  const n = differingKeys(profile.rules).length;
  return n === 0 ? t.same : format(t.differs, { n });
}

/** Masa kuralları profilleri (KURALLAR §7): seç, düzenle, yeni profil. */
export function RuleProfiles() {
  const store = useGameStore();
  const profiles = useGame((st) => st.ruleProfiles);
  const { closeScreen, selectRuleProfile, editRuleProfile, createRuleProfile } = store.getState();
  const all = [classicProfile(t.classicName), ...profiles.custom];

  return (
    <main className={f.screen}>
      <ScreenHeader title={t.title} subtitle={t.subtitle} onBack={closeScreen} />

      <div className={s.profiles} role="radiogroup" aria-label={t.title}>
        {all.map((p) => {
          const on = p.id === profiles.selectedId;
          return (
            <div key={p.id} className={[s.profile, on ? s.profileOn : ""].join(" ")}>
              <button type="button" role="radio" aria-checked={on} className={s.profilePick} onClick={() => selectRuleProfile(p.id)}>
                <span className={on ? s.radioOn : s.radio} aria-hidden="true" />
                <span className={f.rowText}>
                  <span className={f.rowName}>{p.name}</span>
                  <span className={f.rowHint}>{profileSummary(p)}</span>
                </span>
                {on && <span className={s.badge}>{t.selected}</span>}
              </button>
              <button type="button" className={s.edit} aria-label={`${t.edit}: ${p.name}`} onClick={() => editRuleProfile(p.id)}>
                <ChevronIcon size={20} />
              </button>
            </div>
          );
        })}
      </div>

      <button type="button" className={s.newProfile} disabled={!canCreate(profiles)} onClick={createRuleProfile}>
        <PlusIcon size={18} />
        <span className={f.rowText}>
          <span className={f.rowName}>{t.newProfile}</span>
          <span className={f.rowHint}>{canCreate(profiles) ? t.newProfileHint : format(t.limit, { n: MAX_PROFILES })}</span>
        </span>
      </button>
    </main>
  );
}
