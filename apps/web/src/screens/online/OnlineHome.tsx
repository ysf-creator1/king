import { BOT_LEVELS, NAME_MAX_LENGTH, TURN_SECONDS, cleanName, normalizeCode, type BotLevel, type TurnSeconds } from "@king/protocol";
import { useState } from "react";
import { LinkRow, ScreenHeader, Segmented, formStyles as f } from "../../components/Form";
import { PlayIcon } from "../../components/icons";
import { selectedProfile } from "../../game/ruleProfiles";
import { useGame, useGameStore } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { leaveOnlineScreen } from "../../nav/appNav";
import { useOnline, useOnlineStore } from "../../online/useOnline";
import s from "./Online.module.css";

const t = strings.online;

/** Arkadaşlarla oyna: oda kur ya da koda katıl (M7, SPEC §11). */
export function OnlineHome() {
  const game = useGameStore();
  const online = useOnlineStore();
  const status = useOnline((st) => st.status);
  const problem = useOnline((st) => st.problem);
  const saved = useOnline((st) => st.saved);
  const savedName = useOnline((st) => st.name);
  const invite = useOnline((st) => st.inviteCode);
  const profile = selectedProfile(
    useGame((st) => st.ruleProfiles),
    strings.rules.classicName,
  );
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(invite ?? "");
  const [botLevel, setBotLevel] = useState<BotLevel>("medium");
  const [turnSeconds, setTurnSeconds] = useState<TurnSeconds>(30);
  const [nameMissing, setNameMissing] = useState(false);
  const busy = status === "connecting";

  const back = () => leaveOnlineScreen(game, online);

  if (problem === "noServer") {
    return (
      <main className={f.screen}>
        <ScreenHeader title={t.title} subtitle={t.subtitle} onBack={back} />
        <p className={s.notice}>{t.noServer}</p>
      </main>
    );
  }

  const withName = (action: (clean: string) => void) => {
    const clean = cleanName(name);
    if (clean === null) {
      setNameMissing(true);
      return;
    }
    setNameMissing(false);
    action(clean);
  };
  const validCode = normalizeCode(code);

  return (
    <main className={f.screen}>
      <ScreenHeader title={t.title} subtitle={t.subtitle} onBack={back} />

      {saved && (
        <div className={s.savedRow}>
          <button type="button" className={s.saved} disabled={busy} onClick={() => online.getState().resume()}>
            <PlayIcon size={20} />
            <span className={s.savedText}>
              <span className={s.savedTitle}>{t.savedTitle}</span>
              <span className={s.savedHint}>{format(t.savedHint, { code: formatCode(saved.code), name: saved.name })}</span>
            </span>
          </button>
        </div>
      )}

      <label className={s.field}>
        <span className={s.label}>{t.nameLabel}</span>
        <input
          className={s.input}
          value={name}
          maxLength={NAME_MAX_LENGTH}
          placeholder={t.namePlaceholder}
          autoComplete="nickname"
          aria-invalid={nameMissing}
          onChange={(e) => setName(e.target.value)}
        />
        {nameMissing && <span className={s.error}>{t.nameMissing}</span>}
      </label>

      <h2 className={f.section}>{t.joinSection}</h2>
      <form
        className={s.joinRow}
        onSubmit={(e) => {
          e.preventDefault();
          if (validCode) withName((clean) => online.getState().join(validCode, clean));
        }}
      >
        <label className={s.codeField}>
          <span className={s.srOnly}>{t.codeLabel}</span>
          <input
            className={[s.input, s.codeInput].join(" ")}
            value={code}
            inputMode="numeric"
            autoComplete="off"
            maxLength={7}
            placeholder={t.codePlaceholder}
            onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))}
          />
        </label>
        <button type="submit" className={f.primary} disabled={busy || validCode === null}>
          {t.joinButton}
        </button>
      </form>

      <h2 className={f.section}>{t.createSection}</h2>
      <ul className={f.list}>
        <LinkRow name={strings.newGame.tableRules} value={profile.name} onClick={() => game.getState().openScreen("rules")} />
        <Segmented
          id="online-bots"
          label={t.botLevel}
          options={BOT_LEVELS}
          value={botLevel}
          labelOf={(d: BotLevel) => strings.difficulty[`${d}Short`]}
          ariaLabelOf={(d: BotLevel) => strings.difficulty[d]}
          onChange={setBotLevel}
        />
        <Segmented
          id="online-timer"
          label={t.turnTime}
          options={TURN_SECONDS.map(String) as readonly string[]}
          value={String(turnSeconds)}
          labelOf={(o) => (o === "0" ? t.noTimer : format(t.seconds, { n: o }))}
          onChange={(o) => setTurnSeconds(Number(o) as TurnSeconds)}
          hint={t.turnTimeHint}
        />
      </ul>
      <button
        type="button"
        className={f.primary}
        disabled={busy}
        onClick={() => withName((clean) => online.getState().create({ name: clean, rules: profile.rules, botLevel, turnSeconds }))}
      >
        {t.createButton}
      </button>

      {busy && (
        <p className={s.status} role="status">
          {t.connecting}
        </p>
      )}
      {problem && !busy && (
        <p className={s.problem} role="alert">
          {t.problems[problem]}
        </p>
      )}

      <p className={s.privacy}>{t.privacy}</p>
    </main>
  );
}

/** "123456" → "123 456" (okunaklı). */
export function formatCode(code: string): string {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}
