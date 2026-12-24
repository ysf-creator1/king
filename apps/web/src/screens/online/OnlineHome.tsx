import {
  BOT_LEVELS,
  GAME_KINDS,
  NAME_MAX_LENGTH,
  TURN_SECONDS,
  cleanName,
  normalizeCode,
  type BotLevel,
  type GameKind,
  type TurnSeconds,
} from "@king/protocol";
import { LEVELS } from "@king/games";
import { useState } from "react";
import {
  LinkRow,
  ScreenHeader,
  Segmented,
  formStyles as f,
} from "../../components/Form";
import { PlayIcon } from "../../components/icons";
import { selectedProfile } from "../../game/ruleProfiles";
import { gameInfo } from "../../games/catalog";
import { useGame, useGameStore } from "../../game/useGame";
import { format, strings } from "../../i18n";
import { leaveOnlineScreen } from "../../nav/appNav";
import { gameChoice, openMax } from "../../online/lobbyLink";
import { isModuleId, moduleOf } from "../../tables/store";
import { QuickFields } from "../tables/GameSettings";
import { useOnline, useOnlineStore } from "../../online/useOnline";
import { useTablesStore } from "../../tables/useTables";
import s from "./Online.module.css";

const t = strings.online;

/** Arkadaşlarla oyna: oda kur ya da koda katıl (M7, SPEC §11). */
export function OnlineHome() {
  const game = useGameStore();
  const online = useOnlineStore();
  const tables = useTablesStore();
  // Kurulacak oda, sayfasından gelinen oyunundur; ana ekrandan ya da davetten gelindiyse King.
  const gameId = useGame((st) => st.gameId);
  const kind: GameKind = (GAME_KINDS as readonly string[]).includes(gameId)
    ? (gameId as GameKind)
    : "king";
  const gameName = strings.games[kind].name;
  const status = useOnline((st) => st.status);
  const problem = useOnline((st) => st.problem);
  const saved = useOnline((st) => st.saved);
  const savedName = useOnline((st) => st.name);
  const invite = useOnline((st) => st.inviteCode);
  const profile = selectedProfile(
    useGame((st) => st.ruleProfiles),
    strings.rules.classicName,
  );
  // Yazılan ad, Masa ayarlarına gidip dönünce kaybolmasın.
  const [name, setNameState] = useState(draftName ?? savedName);
  const setName = (value: string) => {
    draftName = value;
    setNameState(value);
  };
  const [code, setCode] = useState(invite ?? "");
  const [botLevel, setBotLevel] = useState<BotLevel>("medium");
  const [turnSeconds, setTurnSeconds] = useState<TurnSeconds>(30);
  const [nameMissing, setNameMissing] = useState(false);
  // Davetle gelen önce katılır; oda kurma bölümü istenirse açılır (yanlışlıkla başka oda kurulmasın).
  const [createOpen, setCreateOpen] = useState(invite === null);
  // İki kişilik oyunda (Tavla) boş koltuk olmaz.
  const twoOnly =
    kind !== "king" &&
    gameInfo(kind).players[0] === 2 &&
    gameInfo(kind).players[1] === 2;
  /** Açık oda (Kelime Yarışı): koltuk ve yapay zekâ seçilmez; gerçek zamanlı oyunda sıra süresi de yoktur. */
  const max = openMax(kind);
  const live = isModuleId(kind) && moduleOf(kind).live !== undefined;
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
          <button
            type="button"
            className={s.saved}
            disabled={busy}
            onClick={() => online.getState().resume()}
          >
            <PlayIcon size={20} />
            <span className={s.savedText}>
              <span className={s.savedTitle}>{t.savedTitle}</span>
              <span className={s.savedHint}>
                {format(t.savedHint, {
                  code: formatCode(saved.code),
                  name: saved.name,
                })}
              </span>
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

      <h2 className={f.section}>
        {invite !== null
          ? format(t.joinInvite, { game: gameName })
          : t.joinSection}
      </h2>
      <form
        className={s.joinRow}
        onSubmit={(e) => {
          e.preventDefault();
          if (validCode)
            withName((clean) => online.getState().join(validCode, clean));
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
        <button
          type="submit"
          className={f.primary}
          disabled={busy || validCode === null}
        >
          {t.joinButton}
        </button>
      </form>

      {!createOpen && (
        <button
          type="button"
          className={f.secondary}
          onClick={() => setCreateOpen(true)}
        >
          {t.createInstead}
        </button>
      )}
      {createOpen && (
        <>
          <h2 className={f.section}>
            {format(t.createSection, { game: gameName })}
          </h2>
          {max !== null && <p className={f.rowHint}>{format(t.openHint, { n: max })}</p>}
          <ul className={f.list}>
            {isModuleId(kind) && <QuickFields game={kind} />}
            {kind === "king" ? (
              <LinkRow
                name={strings.newGame.tableRules}
                value={profile.name}
                onClick={() => game.getState().openScreen("rules")}
              />
            ) : (
              <LinkRow
                name={strings.gameMenu.tableSettings}
                onClick={() => game.getState().openScreen("gameSettings")}
              />
            )}
            {!twoOnly && max === null && !(kind !== "king" && gameInfo(kind).chance) && (
              <Segmented
                id="online-bots"
                label={t.botLevel}
                options={kind === "king" ? BOT_LEVELS : LEVELS}
                value={botLevel}
                labelOf={(d: BotLevel) => strings.difficulty[`${d}Short`]}
                ariaLabelOf={(d: BotLevel) => strings.difficulty[d]}
                onChange={setBotLevel}
              />
            )}
            {!live && <Segmented
              id="online-timer"
              label={t.turnTime}
              options={TURN_SECONDS.map(String) as readonly string[]}
              value={String(turnSeconds)}
              labelOf={(o) =>
                o === "0" ? t.noTimer : format(t.seconds, { n: o })
              }
              onChange={(o) => setTurnSeconds(Number(o) as TurnSeconds)}
              hint={t.turnTimeHint}
            />}
          </ul>
          <button
            type="button"
            className={f.primary}
            disabled={busy}
            onClick={() =>
              withName((clean) =>
                online.getState().create({
                  ...gameChoice(kind, game, tables),
                  name: clean,
                  botLevel,
                  turnSeconds,
                }),
              )
            }
          >
            {t.createButton}
          </button>
        </>
      )}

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

/** Çevrimiçi ekranda yazılıp henüz kaydedilmemiş ad (ekran kapanıp açılınca geri gelir). */
let draftName: string | null = null;

/** "123456" → "123 456" (okunaklı). */
export function formatCode(code: string): string {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}
