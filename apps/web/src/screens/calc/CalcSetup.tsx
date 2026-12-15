import { SEATS, type PerSeat, type Seat, type SelectionMode } from "@king/engine";
import { useState } from "react";
import { BackIcon } from "../../components/icons";
import { classicProfile, findProfile, selectedProfile } from "../../game/ruleProfiles";
import { useGame } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { MAX_NAME_LENGTH, MAX_SESSION_NAME_LENGTH } from "../../scorekeeper/model";
import { useCalc, useCalcStore } from "../../scorekeeper/useCalc";
import s from "./Calc.module.css";

const t = strings.calc;

function defaultName(): string {
  return format(t.defaultSessionName, { day: t.days[new Date().getDay()]! });
}

/** Yeni hesap: oturum adı, oyuncular (oturuş sırasıyla), seçim düzeni, ilk seçen. */
export function CalcSetup() {
  const store = useCalcStore();
  // Son hesabın oyuncuları ve düzeni varsayılan olur (aynı masa genelde yine oynar).
  const last = useCalc((st) => st.sessions[0] ?? null);
  const [name, setName] = useState(defaultName);
  const [players, setPlayers] = useState<string[]>(() =>
    last ? [...last.players] : SEATS.map((seat) => format(t.defaultPlayer, { n: seat + 1 })),
  );
  const profiles = useGame((st) => st.ruleProfiles);
  const classicName = strings.rules.classicName;
  const [profileId, setProfileId] = useState(() => selectedProfile(profiles, classicName).id);
  const profile = findProfile(profiles, profileId, classicName) ?? classicProfile(classicName);
  const allProfiles = [classicProfile(classicName), ...profiles.custom];
  const [mode, setMode] = useState<SelectionMode>(() => selectedProfile(profiles, classicName).rules.selectionMode);
  const [first, setFirst] = useState<Seat>(0);
  const label = (seat: Seat) => players[seat]?.trim() || format(t.defaultPlayer, { n: seat + 1 });

  const start = () =>
    store.getState().create({
      name: name.trim() || defaultName(),
      players: SEATS.map(label) as unknown as PerSeat<string>,
      selectionMode: mode,
      rules: profile.rules,
      firstSelector: first,
    });

  return (
    <main className={s.screen}>
      <header className={s.header}>
        <div className={s.headLeft}>
          <button type="button" className={s.back} aria-label={strings.app.back} onClick={() => store.getState().openList()}>
            <BackIcon size={22} />
          </button>
          <h1 className={s.title}>{t.setupTitle}</h1>
        </div>
      </header>

      <label className={s.field}>
        <span className={s.label}>{t.sessionName}</span>
        <input className={s.input} value={name} maxLength={MAX_SESSION_NAME_LENGTH} onChange={(e) => setName(e.target.value)} />
      </label>

      <h2 className={s.section}>{t.players}</h2>
      <p className={s.note}>{t.playersHint}</p>
      <div className={s.playerFields}>
        {SEATS.map((seat) => (
          <label key={seat} className={s.field}>
            <span className={s.label}>{format(t.playerN, { n: seat + 1 })}</span>
            <input
              className={s.input}
              value={players[seat]}
              maxLength={MAX_NAME_LENGTH}
              onChange={(e) => setPlayers((prev) => prev.map((v, i) => (i === seat ? e.target.value : v)))}
            />
          </label>
        ))}
      </div>

      {allProfiles.length > 1 && (
        <>
          <h2 className={s.section} id="calc-rules">
            {strings.newGame.tableRules}
          </h2>
          <div className={s.profileChips} role="radiogroup" aria-labelledby="calc-rules">
            {allProfiles.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={p.id === profile.id}
                className={p.id === profile.id ? s.segOn : s.seg}
                onClick={() => {
                  setProfileId(p.id);
                  setMode(p.rules.selectionMode);
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
        </>
      )}

      <h2 className={s.section} id="calc-mode">
        {strings.newGame.selectionMode}
      </h2>
      <div className={s.segment} role="radiogroup" aria-labelledby="calc-mode">
        {(["secmeli", "naturel"] as const).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} className={mode === m ? s.segOn : s.seg} onClick={() => setMode(m)}>
            {strings.newGame[m]}
          </button>
        ))}
      </div>

      <h2 className={s.section} id="calc-first">
        {t.firstSelector}
      </h2>
      <div className={s.segment} role="radiogroup" aria-labelledby="calc-first">
        {SEATS.map((seat) => (
          <button
            key={seat}
            type="button"
            role="radio"
            aria-checked={first === seat}
            className={first === seat ? s.segOn : s.seg}
            onClick={() => setFirst(seat)}
          >
            {label(seat)}
          </button>
        ))}
      </div>
      <p className={s.note}>
        {t.firstSelectorHint} {strings.newGame.tableRules}: {profile.name}.
      </p>

      <button type="button" className={s.start} onClick={start}>
        {t.start}
      </button>
    </main>
  );
}
