import type { ReactNode } from "react";
import { strings } from "../i18n";
import {
  BookIcon,
  CalculatorIcon,
  CardsIcon,
  ChartIcon,
  OfflineIcon,
  SettingsIcon,
  StarIcon,
  TutorIcon,
} from "../components/icons";
import s from "./MainMenu.module.css";

const t = strings;

function ModeButton({ icon, title, hint }: { icon: ReactNode; title: string; hint: string }) {
  return (
    <button type="button" className={s.mode}>
      <span className={s.modeIcon}>{icon}</span>
      <span className={s.modeText}>
        <span className={s.modeTitle}>{title}</span>
        <span className={s.modeHint}>{hint}</span>
      </span>
    </button>
  );
}

/** Ana menü (design/screens/01-ana-menu.png). M0: yalnız görünüm, düğmeler sonraki aşamalarda bağlanacak. */
export function MainMenu() {
  return (
    <main className={s.screen}>
      <div className={s.topBar}>
        <span className={s.offlineBadge}>
          <OfflineIcon size={14} />
          {t.app.offlineBadge}
        </span>
        <button type="button" className={s.iconButton} aria-label={t.app.settings}>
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

      <nav className={s.modes}>
        <ModeButton icon={<CardsIcon />} title={t.menu.vsComputer} hint={t.menu.vsComputerHint} />
        <ModeButton icon={<TutorIcon />} title={t.menu.tutor} hint={t.menu.tutorHint} />
        <ModeButton icon={<CalculatorIcon />} title={t.menu.scorekeeper} hint={t.menu.scorekeeperHint} />
      </nav>

      <div className={s.footer}>
        <button type="button" className={s.footerButton}>
          <BookIcon size={20} />
          {t.menu.rules}
        </button>
        <button type="button" className={s.footerButton}>
          <ChartIcon size={20} />
          {t.menu.stats}
        </button>
        <button type="button" className={s.footerButton}>
          <StarIcon size={20} />
          {t.menu.achievements}
        </button>
      </div>
    </main>
  );
}
