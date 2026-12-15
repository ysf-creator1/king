import { viewFor } from "@king/engine";
import type { ReactNode } from "react";
import { HUMAN_SEAT } from "../game/session";
import { useOnline, useOnlineStore } from "../online/useOnline";
import { formatCode } from "./online/OnlineHome";
import { useGame, useGameStore } from "../game/useGame";
import { contractName, format, formatScore, strings } from "../i18n";
import {
  BookIcon,
  CalculatorIcon,
  CardsIcon,
  ChartIcon,
  FriendsIcon,
  OfflineIcon,
  PlayIcon,
  SettingsIcon,
  StarIcon,
  TutorIcon,
} from "../components/icons";
import s from "./MainMenu.module.css";

const t = strings;

function ModeButton({ icon, title, hint, onClick }: { icon: ReactNode; title: string; hint: string; onClick?: () => void }) {
  return (
    <button type="button" className={s.mode} onClick={onClick}>
      <span className={s.modeIcon}>{icon}</span>
      <span className={s.modeText}>
        <span className={s.modeTitle}>{title}</span>
        <span className={s.modeHint}>{hint}</span>
      </span>
    </button>
  );
}

function ContinueCard() {
  const store = useGameStore();
  const saved = useGame((st) => st.saved);
  if (saved === null) return null;
  const view = viewFor(saved.state, HUMAN_SEAT);
  const hint = format(t.menu.continueHint, {
    hand: view.handIndex + 1,
    total: view.totalHands,
    contract: view.contract ? contractName(view.contract, view.trump) : t.menu.choosing,
    score: formatScore(view.totals[HUMAN_SEAT]),
  });
  return (
    <button type="button" className={s.continue} onClick={() => store.getState().continueGame()}>
      <PlayIcon size={22} />
      <span className={s.modeText}>
        <span className={s.modeTitle}>{t.menu.continueTitle}</span>
        <span className={s.continueHint}>{hint}</span>
      </span>
    </button>
  );
}

/** Kayıtlı çevrimiçi oda: sayfa yenilense ya da uygulama kapansa da aynı koltuğa dönülür (SPEC §11). */
function OnlineContinueCard() {
  const store = useGameStore();
  const online = useOnlineStore();
  const saved = useOnline((st) => st.saved);
  if (saved === null) return null;
  return (
    <button
      type="button"
      className={s.continue}
      onClick={() => {
        online.getState().resume();
        store.getState().goTo("online");
      }}
    >
      <PlayIcon size={22} />
      <span className={s.modeText}>
        <span className={s.modeTitle}>{t.menu.onlineContinue}</span>
        <span className={s.continueHint}>{format(t.online.savedHint, { code: formatCode(saved.code), name: saved.name })}</span>
      </span>
    </button>
  );
}

/** Ana menü (design/screens/01-ana-menu.png). */
export function MainMenu() {
  const store = useGameStore();
  return (
    <main className={s.screen}>
      <div className={s.topBar}>
        <span className={s.offlineBadge}>
          <OfflineIcon size={14} />
          {t.app.offlineBadge}
        </span>
        <button type="button" className={s.iconButton} aria-label={t.app.settings} onClick={() => store.getState().openScreen("settings")}>
          <SettingsIcon size={20} />
        </button>
      </div>

      <header className={s.hero}>
        <div className={s.miniCards} aria-hidden="true">
          <span className={s.miniCard}>♠</span>
          <span className={s.miniCard}>♥</span>
          <span className={s.miniCard}>K♥</span>
          <span className={s.miniCard}>♣</span>
        </div>
        <h1 className={s.title}>{t.app.name}</h1>
        <p className={s.tagline}>{t.app.tagline}</p>
      </header>

      <ContinueCard />
      <OnlineContinueCard />

      <nav className={s.modes}>
        <ModeButton
          icon={<CardsIcon />}
          title={t.menu.vsComputer}
          hint={t.menu.vsComputerHint}
          onClick={() => store.getState().goTo("newGame")}
        />
        <ModeButton icon={<TutorIcon />} title={t.menu.tutor} hint={t.menu.tutorHint} onClick={() => store.getState().openTraining()} />
        <ModeButton
          icon={<CalculatorIcon />}
          title={t.menu.scorekeeper}
          hint={t.menu.scorekeeperHint}
          onClick={() => store.getState().goTo("calc")}
        />
        <ModeButton icon={<FriendsIcon />} title={t.menu.online} hint={t.menu.onlineHint} onClick={() => store.getState().goTo("online")} />
      </nav>

      <div className={s.footer}>
        <button type="button" className={s.footerButton} onClick={() => store.getState().openScreen("lessons")}>
          <BookIcon size={20} />
          {t.menu.rules}
        </button>
        <button type="button" className={s.footerButton} onClick={() => store.getState().openScreen("stats")}>
          <ChartIcon size={20} />
          {t.menu.stats}
        </button>
        <button type="button" className={s.footerButton} disabled>
          <StarIcon size={20} />
          {t.menu.achievements}
          <span className={s.soon}>{t.app.comingSoon}</span>
        </button>
      </div>
    </main>
  );
}
