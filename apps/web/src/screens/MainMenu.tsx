import { useState } from "react";
import { viewFor } from "@king/engine";
import { FriendsIcon, MedalIcon, PlayIcon, SettingsIcon } from "../components/icons";
import { ProgressSheet } from "./progress/ProgressSheet";
import { HUMAN_SEAT } from "../game/session";
import { useGame, useGameStore } from "../game/useGame";
import { SECTION_ART } from "../games/art";
import { latestSaved, moduleOf, HUMAN } from "../tables/store";
import { useTables, useTablesStore } from "../tables/useTables";
import { GAMES, SECTION_IDS, gameInfo, type SectionId } from "../games/catalog";
import { format, formatScore, strings } from "../i18n";
import { useOnline, useOnlineStore } from "../online/useOnline";
import { formatCode } from "./online/OnlineHome";
import { MailButton, PresenceChip } from "./online/Presence";
import s from "./MainMenu.module.css";

const t = strings;

function ResumeRow({ title, hint, online = false, onClick }: { title: string; hint: string; online?: boolean; onClick(): void }) {
  return (
    <button type="button" className={[s.resume, online ? s.resumeOnline : ""].join(" ")} onClick={onClick}>
      {online ? <FriendsIcon size={24} /> : <PlayIcon size={24} />}
      <span className={s.resumeText}>
        <span className={s.resumeTitle}>{title}</span>
        <span className={s.resumeHint}>{hint}</span>
      </span>
    </button>
  );
}

/** Bitmemiş bilgisayara karşı oyun; birden çoksa en son oynanan (diğerleri kendi oyun sayfasında). */
function ContinueRow() {
  const store = useGameStore();
  const saved = useGame((st) => st.saved);
  const tables = useTables((st) => st.saved);
  const lastResult = useTables((st) => st.results.at(-1) ?? null);
  const options = useTables((st) => st.options);
  const tablesStore = useTablesStore();
  const table = latestSaved(tables);
  if (table !== null && (saved === null || table.savedAt > saved.updatedAt)) {
    const view = moduleOf(table.game).viewFor(table.state, HUMAN);
    const hint = format(t.tables.menuHint, { game: t.games[table.game].name, n: view.round + 1 });
    return <ResumeRow title={t.menu.continueTitle} hint={hint} onClick={() => store.getState().resumeTable(table.game)} />;
  }
  if (saved === null) {
    // Yarım oyun yok: son biten oyuna tek dokunuşla yeni maç ("Tekrar oyna: Okey · Orta").
    if (lastResult === null) return null;
    const game = lastResult.game;
    const level = gameInfo(game).chance ? t.gameMenu.chanceGame : t.difficulty[options[game].level];
    const replay = () => {
      tablesStore.getState().start(game);
      store.getState().resumeTable(game);
    };
    return <ResumeRow title={t.menu.replayTitle} hint={format(t.menu.replayHint, { game: t.games[game].name, level })} onClick={replay} />;
  }
  const view = viewFor(saved.state, HUMAN_SEAT);
  const hint = format(t.menu.continueHint, {
    game: t.games.king.name,
    hand: view.handIndex + 1,
    total: view.totalHands,
    score: formatScore(view.totals[HUMAN_SEAT]),
  });
  return <ResumeRow title={t.menu.continueTitle} hint={hint} onClick={() => store.getState().continueGame()} />;
}

/** En son oyunun dışındaki yarım oyunlar: küçük düğmeler (oyun sayfasına gitmeden sürer). */
function OtherSaved() {
  const store = useGameStore();
  const saved = useGame((st) => st.saved);
  const tables = useTables((st) => st.saved);
  const latest = latestSaved(tables);
  const kingFirst = saved !== null && (latest === null || saved.updatedAt >= latest.savedAt);
  const others = Object.values(tables)
    .filter((table) => kingFirst || table.game !== latest?.game)
    .sort((a, b) => b.savedAt - a.savedAt);
  const items = [...others.map((table) => ({ id: table.game, onClick: () => store.getState().resumeTable(table.game) })), ...(saved !== null && !kingFirst ? [{ id: "king" as const, onClick: () => store.getState().continueGame() }] : [])];
  if (items.length === 0) return null;
  return (
    <div className={s.others} role="group" aria-label={t.menu.otherSaved}>
      <span className={s.othersLabel}>{t.menu.otherSaved}</span>
      {items.map((item) => (
        <button key={item.id} type="button" className={s.otherButton} onClick={item.onClick}>
          {t.games[item.id].name}
        </button>
      ))}
    </div>
  );
}

/** Kayıtlı çevrimiçi oda: sayfa yenilense ya da uygulama kapansa da aynı koltuğa dönülür (SPEC §11). */
function OnlineContinueRow() {
  const store = useGameStore();
  const online = useOnlineStore();
  const saved = useOnline((st) => st.saved);
  if (saved === null) return null;
  return (
    <ResumeRow
      online
      title={t.menu.onlineContinue}
      hint={format(t.online.savedHint, { code: formatCode(saved.code), name: saved.name })}
      onClick={() => {
        online.getState().resume();
        store.getState().goTo("online");
      }}
    />
  );
}

function SectionCard({ section }: { section: SectionId }) {
  const store = useGameStore();
  const games = GAMES.filter((g) => g.section === section);
  const soon = games.every((g) => !g.ready);
  return (
    <button type="button" className={s.section} data-section={section} onClick={() => store.getState().openSection(section)}>
      <img className={s.sectionArt} src={SECTION_ART[section]} alt="" />
      <span className={s.sectionText}>
        <span className={s.sectionTitle}>{t.sections[section]}</span>
        {soon && <span className={s.soon}>{t.app.comingSoon}</span>}
      </span>
    </button>
  );
}

/** Ana ekran (docs/OYUNHANE.md): yarım oyun, sonra üç bölüm. */
export function MainMenu() {
  const store = useGameStore();
  const [progressOpen, setProgressOpen] = useState(false);
  return (
    <main className={s.screen}>
      <header className={s.topBar}>
        <div className={s.brand}>
          <h1 className={s.title}>{t.app.name}</h1>
          <p className={s.tagline}>{t.app.tagline}</p>
        </div>
        <PresenceChip />
        <MailButton className={s.iconButton} />
        <button type="button" className={s.iconButton} aria-label={t.progress.button} onClick={() => setProgressOpen(true)} data-testid="progress-button">
          <MedalIcon size={24} />
        </button>
        <button type="button" className={s.iconButton} aria-label={t.app.settings} onClick={() => store.getState().openSettings(null)}>
          <SettingsIcon size={24} />
        </button>
      </header>

      <ContinueRow />
      <OtherSaved />
      <OnlineContinueRow />

      <nav className={s.sections}>
        {SECTION_IDS.map((section) => (
          <SectionCard key={section} section={section} />
        ))}
      </nav>
      {progressOpen && <ProgressSheet onClose={() => setProgressOpen(false)} />}
    </main>
  );
}
